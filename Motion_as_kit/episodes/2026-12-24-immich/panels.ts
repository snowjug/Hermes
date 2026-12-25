// The 2D content of each beat of the Immich video. Every function is pure in t; `A` holds word anchors (seconds).
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import * as U from './ui';
import type { C } from './ui';
import { K, print, drawScene } from './atlas';
import type { World } from './swarm';

export type A = Record<string, number>;
const { BLACK, BOLD, MED, MONO, MONOB, BONE, ASH, BLUE, AMBER, RED, GREEN, APPBLUE, pr, ob, win, sm, box, text, tw, chip, headline, rise } = U;
/** content time snapped to the frame grid: counters and typing must not smear across motion-blur sub-samples */
export const snapT = (t: number) => Math.round(t * 30) / 30;

// ---------------------------------------------------------------- hook (lines 0-1)
export function hook(c: C, t: number, A: A, world: World) {
  const out = 1 - pr(t, A.nameAt! - 0.25, A.nameAt!, (x) => x);
  c.save(); c.globalAlpha *= out;
  // the screen centre and width of result slot j of the swarm's row (main.ts beats: S.row(DOGS))
  const slot = (j: number): [number, number, number] => {
    const x = (j - 2.5) * 2.34;
    const [sx, sy] = world.project(x, -1.0, 0.4);
    return [sx, sy, (world.project(x + 1.06, -1.0, 0.4)[0] - sx) * 2];
  };
  // the hero: the photo the search finds, big on frame 0, then it takes its place in the middle of the results
  if (t < 1.5) {
    const e = pr(t, 0.9, 1.5, ease.inOutCubic);
    const [sx, sy, sw] = slot(2);
    print(c, K.dogsnow, 0, lerp(960, sx, e), lerp(700, sy, e), lerp(640, sw, e));
  }
  // the headline: the whole promise readable from frame 0, then "no tagging" for the second example
  U.scrim(c, 960, 205, 1000, 300, 0.95);
  const swap = A.no! - 0.1;
  if (t < swap) {
    headline(c, 'DESCRIBE A PHOTO.', 960, 178, 118, BLACK, BONE, t, -1, { tOut: swap });
    headline(c, 'Your own computer finds it.', 960, 262, 58, BOLD, AMBER, t, A.your!, { times: [A.your! - 0.05, A.own! - 0.05, A.computer! - 0.05, A.finds! - 0.05, A.it0! - 0.1], tOut: swap });
  } else {
    headline(c, 'NO TAGGING.', 960, 178, 118, BLACK, BONE, t, swap, { times: [A.no! - 0.08, A.tagging! - 0.08] });
    headline(c, 'Just type what you remember.', 960, 262, 58, BOLD, AMBER, t, A.just!, { times: [A.just! - 0.05, A.type! - 0.05, A.what! - 0.05, A.you1! - 0.05, A.remember! - 0.05] });
  }
  // the query: there on frame 0 (the thumbnail's moment), retyped for the second example
  const second = t >= A.just! - 0.1;
  const q = second ? 'birthday cake' : 'dog in the snow';
  const t0 = second ? A.just! : -2, dur = second ? Math.max(0.5, A.remember! - A.just!) : 0.65;
  const pop = second ? 1 : 1 + 0.035 * Math.max(0, 1 - Math.abs(t - 0.35) / 0.2);
  c.save(); c.translate(960, 352); c.scale(pop, pop); c.translate(-960, -352);
  U.searchBar(c, 510, 308, 900, 88, q, snapT(t), t0, dur);
  c.restore();
  // the matches land: a green check sweeps across the six results (dogs, then the cakes of the second search)
  const sweeps: [number, number, number][] = [[2.42, 0.08, 1 - pr(t, A.just! - 0.35, A.just! - 0.15, (x) => x)], [A.just! + 1.15, 0.07, 1]];
  for (const [t0s, step, fade] of sweeps) for (let j = 0; j < 6; j++) {
    const at = t0s + j * step;
    const k = ob((t - at) / 0.3);
    if (k <= 0 || fade <= 0) continue;
    const [sx, sy, sw] = slot(j), h = sw * 0.75;
    const glow = pr(t, at, at + 0.12) * (1 - pr(t, at + 0.2, at + 0.6));
    c.save(); c.globalAlpha *= fade;
    if (glow > 0) {
      c.strokeStyle = `rgba(94,230,168,${0.9 * glow})`; c.lineWidth = 9;
      c.beginPath(); c.roundRect(sx - sw / 2 - 5, sy - h / 2 - 5, sw + 10, h + 10, 14); c.stroke();
    }
    c.translate(sx + sw / 2 - 14, sy - h / 2 + 14); c.scale(k, k);
    c.fillStyle = 'rgba(12,10,20,0.92)'; c.beginPath(); c.arc(0, 0, 26, 0, TAU); c.fill();
    c.strokeStyle = GREEN; c.lineWidth = 3; c.stroke();
    U.checkMark(c, 0, 0, 13, GREEN, 5, pr(t, at + 0.05, at + 0.3));
    c.restore();
  }
  // "your own computer": the server that answers
  const pill = rise(t, A.your! - 0.02);
  const s = pill.u > 0 ? pill.s * (1 - pr(t, A.no! - 0.2, A.no!, (x) => x)) : 0;
  if (s > 0) {
    c.save(); c.translate(960, 880 + 30 * (1 - pill.a)); c.scale(s, s); c.globalAlpha *= pill.a;
    box(c, -360, -46, 720, 92, 46, 'rgba(12,10,20,0.92)', GREEN, 3);
    U.serverGlyph(c, -300, -2, 0.82, GREEN);
    text(c, 'a free Google Photos alternative', 34, 13, 38, BOLD, BONE, 'center');
    c.restore();
  }
  // "no tagging by hand": manual tags stuck on three of the results, struck out and torn off
  const tags = ['#dog', '#snow', '#walk-2'];
  tags.forEach((s2, i) => {
    const a = A.no! - 0.05 + i * 0.1;
    if (t < a || t > A.just! + 0.4) return;
    const k = ob((t - a) / 0.3);
    const [sx, sy, sw] = slot([0, 2, 4][i]!);
    const fall = pr(t, A.hand! + 0.12 + i * 0.06, A.hand! + 0.75 + i * 0.06, ease.inQuad);
    const y = sy + sw * 0.3 + fall * 420;
    c.save(); c.translate(sx, y); c.rotate((i - 1) * 0.08 + fall * 0.7 * (i - 1 || 0.7)); c.scale(k, k); c.globalAlpha *= 1 - fall;
    const w = chip(c, 0, 0, s2, 52, { fill: '#2b2740', col: BONE, line: 'rgba(157,153,187,0.9)', fam: MONOB });
    const st = pr(t, A.hand! - 0.12 + i * 0.05, A.hand! + 0.1 + i * 0.05);
    if (st > 0) { c.strokeStyle = RED; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(-w / 2 - 10, 28); c.lineTo(-w / 2 - 10 + (w + 20) * st, 28 - 56 * st); c.stroke(); }
    c.restore();
  });
  c.restore();
}

// ---------------------------------------------------------------- the name (line 2)
export function title(c: C, t: number, A: A) {
  U.scrim(c, 960, 490, 900, 420, 0.93);
  c.save(); c.translate(960, 470);
  const nameW = tw('immich', BLACK, 210, 2), x0 = -(140 + 44 + nameW) / 2;
  const f = ob((t - A.immich! + 0.37) / 0.45);
  c.save(); c.translate(x0 + 70, -46); c.rotate((1 - f) * -1.6); c.scale(f, f); U.flower(c, 0, 0, 66); c.restore();
  // the name, letter by letter out of a mask
  let lx = x0 + 184;
  for (const [i, ch] of [...'immich'].entries()) {
    const w = tw(ch, BLACK, 210) + 2;
    const u = clamp((t - (A.immich! - 0.35) - i * 0.045) / 0.32);
    if (u > 0) {
      c.save(); c.globalAlpha *= clamp(u * 3);
      c.beginPath(); c.rect(lx - 12, -200, w + 24, 280); c.clip();
      text(c, ch, lx, 22 + (1 - ease.outBack(u)) * 190, 210, BLACK, BONE, 'left');
      c.restore();
    }
    lx += w;
  }
  c.restore();
  chip(c, 1400, 290, 'say it like "image"', 36, { t, t0: A.immich! + 0.25, fill: 'rgba(12,10,20,0.92)', col: AMBER, line: AMBER });
  headline(c, 'photo and video library you run yourself', 960, 590, 54, BOLD, BONE, t, A.free! - 0.05);
  const chips: [string, number, string, string, string][] = [
    ['FREE', A.free!, 'rgba(94,230,168,0.16)', GREEN, GREEN],
    ['OPEN SOURCE', A.open!, 'rgba(124,155,255,0.18)', BLUE, BLUE],
    ['AGPL-3.0', A.source!, 'rgba(157,153,187,0.16)', BONE, ASH],
  ];
  const widths = chips.map(([s]) => tw(s, BOLD, 40) + 40 * 1.2);
  let cx = 960 - (widths.reduce((a, b) => a + b, 0) + 34 * 2) / 2;
  chips.forEach(([s, at, fill, col, line], i) => {
    // once all three are up, each gives one little jump in turn
    const hop = Math.sin(Math.PI * clamp((t - (A.source! + 0.5 + i * 0.18)) / 0.32));
    chip(c, cx + widths[i]! / 2, 692 - 14 * hop, s, 40, { t, t0: at, fill, col, line, pad: 1.2 });
    cx += widths[i]! + 34;
  });
}

// ---------------------------------------------------------------- like Google Photos, but yours (line 3)
export function yours(c: C, t: number, A: A) {
  U.scrim(c, 960, 170, 800, 190, 0.92);
  headline(c, 'Think Google Photos,', 960, 160, 76, BLACK, BONE, t, A.think!, { times: [A.think! - 0.08, A.google! - 0.08, A.photos! - 0.08] });
  headline(c, 'except the server is yours.', 960, 248, 66, BOLD, AMBER, t, A.except!, { times: [A.except! - 0.08, A.the3! - 0.08, A.server! - 0.08, A.is3! - 0.08, A.yours! - 0.08] });
  const left = 1 - 0.55 * pr(t, A.server! - 0.1, A.server! + 0.5);
  c.save(); c.globalAlpha *= left;
  U.scrim(c, 340, 600, 260, 230, 0.9);
  U.cloudGlyph(c, 340, 560 + 8 * Math.sin(t * 1.7), 2.0, ASH, 'rgba(40,36,60,0.88)');
  box(c, 210, 680, 260, 58, 29, 'rgba(12,10,20,0.92)', 'rgba(157,153,187,0.5)', 2);
  text(c, 'their cloud', 340, 720, 40, BOLD, ASH, 'center');
  c.restore();
  chip(c, 1500, 860, 'your server', 46, { t, t0: A.yours! - 0.15, fill: 'rgba(94,230,168,0.18)', col: GREEN, line: GREEN });
}

// ---------------------------------------------------------------- proof (line 4)
export function proof(c: C, t: number, A: A) {
  const card = rise(t, A.has! - 0.2);
  const base = c.globalAlpha;
  // the repo card holds the centre, then makes room for the release
  const slide = pr(t, A.version! - 0.45, A.version!, ease.inOutCubic), grow = lerp(1.1, 1, slide);
  c.save(); c.translate(lerp(960, 600, slide), 510 + 40 * (1 - card.a)); c.scale(card.s * grow, card.s * grow); c.globalAlpha = base * card.a;
  box(c, -470, -270, 940, 570, 28, 'rgba(18,16,30,0.97)', 'rgba(157,153,187,0.45)', 2);
  U.flower(c, -400, -192, 30);
  text(c, 'immich-app / immich', -352, -178, 46, BOLD, BONE);
  chip(c, 330, -196, 'Public', 26, { fill: 'rgba(0,0,0,0)', col: ASH, line: 'rgba(157,153,187,0.6)', fam: MED });
  text(c, 'High performance self-hosted photo', -420, -96, 38, MED, ASH);
  text(c, 'and video management solution', -420, -46, 38, MED, ASH);
  // licence, ringed when spoken
  chip(c, -300, 24, 'AGPL-3.0', 32, { fill: 'rgba(157,153,187,0.14)', col: BONE, line: ASH });
  // the star counter lands on the real number as 'stars' is said
  const u = clamp((snapT(t) - (A.has! - 0.1)) / (A.stars! - A.has!));
  const n = u >= 1 ? 123829 : Math.floor(123829 * ease.outCubic(u));
  // the Star button is pressed as the word is said
  const starred = t >= A.stars!, press = 1 - 0.09 * Math.max(0, 1 - Math.abs(t - A.stars!) / 0.14);
  c.save(); c.translate(352, 24); c.scale(press, press);
  box(c, -108, -31, 216, 62, 14, starred ? 'rgba(255,184,92,0.16)' : 'rgba(157,153,187,0.14)', starred ? AMBER : 'rgba(157,153,187,0.6)', 2);
  U.star(c, -68, 0, 17, starred ? AMBER : ASH);
  text(c, starred ? 'Starred' : 'Star', -40, 12, 34, BOLD, BONE);
  c.restore();
  // a burst of little stars as the ring closes
  const burst = (t - (A.stars! + 0.5)) / 0.7;
  if (burst > 0 && burst < 1) {
    c.save(); c.globalAlpha *= 1 - burst;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3, r = 60 + 150 * ease.outCubic(burst);
      U.star(c, -380 + Math.cos(a) * r, 150 + Math.sin(a) * r * 0.8, 14 * (1 - 0.6 * burst), i % 2 ? AMBER : BONE);
    }
    c.restore();
  }
  U.star(c, -380, 150, 46 * (1 + 0.14 * Math.max(0, 1 - Math.abs(t - A.stars!) / 0.2)), AMBER);
  text(c, n.toLocaleString('en-US'), -310, 180, 110, BLACK, BONE);
  c.save(); c.globalAlpha *= pr(t, A.stars!, A.stars! + 0.2);
  text(c, 'GitHub stars · 24 Dec 2026', -302, 272, 34, MONO, ASH);
  c.restore();
  const ring = pr(t, A.stars! + 0.1, A.stars! + 0.55, ease.inOutCubic);
  if (ring > 0) {
    c.strokeStyle = AMBER; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.ellipse(-130, 140, 340, 86, -0.02, -Math.PI * 0.62, -Math.PI * 0.62 + TAU * ring); c.stroke();
  }
  c.restore();
  // version 4: the release card with fairy lights
  const rel = rise(t, A.version! - 0.1);
  if (rel.u > 0) {
    c.save(); c.translate(1440 + 80 * (1 - rel.a), 520); c.scale(rel.s, rel.s); c.rotate(-0.03 + 0.12 * (1 - ease.outCubic(rel.u)));
    c.globalAlpha = base * rel.a;
    box(c, -300, -230, 600, 460, 30, 'rgba(36,30,66,0.97)', BLUE, 3);
    c.strokeStyle = 'rgba(157,153,187,0.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-330, -240); c.quadraticCurveTo(0, -190, 330, -240); c.stroke();
    for (let i = 0; i < 13; i++) {
      const x = -310 + i * 51.6, y = -240 + 50 * Math.sin((i / 12) * Math.PI) * 0.5 + 4;
      const on = 0.55 + 0.45 * Math.sin(t * 5 + i * 1.9);
      c.globalAlpha = base * rel.a * 0.35 * on; c.fillStyle = ['#ffd166', '#ff5d6c', '#5ee6a8', '#7c9bff'][i % 4]!; c.beginPath(); c.arc(x, y + 10, 20, 0, TAU); c.fill();
      c.globalAlpha = base * rel.a; c.beginPath(); c.arc(x, y + 10, 8, 0, TAU); c.fill();
    }
    text(c, 'RELEASE', 0, -110, 32, MONOB, ASH, 'center', 6);
    text(c, 'v4.0.0', 0, 40, 160, BLACK, BONE, 'center');
    text(c, '18 December 2026', 0, 120, 40, BOLD, BLUE, 'center');
    c.save(); c.globalAlpha *= pr(t, A.christmas! - 0.6, A.christmas! - 0.3);
    chip(c, 0, 186, 'just before Christmas', 36, { fill: 'rgba(255,93,108,0.18)', col: '#FFD9DC', line: RED });
    c.restore();
    c.restore();
  }
}

// ---------------------------------------------------------------- phone backup (lines 5-6)
/** the Backup screen, after the app's own documentation screenshot (large type: it is read on a small 3D phone) */
export function phoneScreen(c: C, t: number, A: A) {
  const W = 600, H = 1240;
  c.fillStyle = '#131316'; c.fillRect(0, 0, W, H);
  text(c, '2:34', 40, 66, 40, BOLD, BONE);
  U.wifi(c, 470, 66, 28, BONE, 6);
  c.fillStyle = BONE; c.fillRect(510, 40, 54, 28); c.fillStyle = '#131316'; c.fillRect(516, 46, 42, 16); c.fillStyle = BONE; c.fillRect(516, 46, 38, 16);
  c.strokeStyle = APPBLUE; c.lineWidth = 9; c.beginPath(); c.moveTo(60, 124); c.lineTo(36, 148); c.lineTo(60, 172); c.stroke();
  text(c, 'Backup', W / 2, 170, 66, BOLD, APPBLUE, 'center');
  const card = (y: number, h: number) => box(c, 24, y, W - 48, h, 30, '#1c1e23', '#2d3038', 3);
  card(214, 216);
  text(c, 'Backup Albums', 52, 298, 50, BOLD, BONE);
  const sel = t >= A.albums! ? 'Camera roll' : 'none yet';
  text(c, sel, 52, 382, 44, MED, APPBLUE);
  const press = 1 - 0.08 * Math.max(0, 1 - Math.abs(t - A.pick!) / 0.14);
  c.save(); c.translate(478, 366); c.scale(press, press); box(c, -80, -40, 160, 80, 40, APPBLUE); text(c, 'Select', 0, 15, 40, BOLD, '#0d1b33', 'center'); c.restore();
  // the upload count: nothing until an album is picked (the app counts selected albums), then 5 to 223 as the photos fly
  const picked = t >= A.albums!;
  const sent = picked ? Math.round(lerp(5, 223, ease.inOutCubic(clamp((snapT(t) - (A.background! - 0.2)) / 1.2)))) : 0;
  const total = picked ? 223 : 0, done = sent >= 223;
  const rows: [string, string][] = [['Total', String(total)], ['Backup', String(sent)], ['Remainder', String(total - sent)]];
  rows.forEach(([a, n], i) => {
    const y = 456 + i * 168;
    card(y, 148);
    text(c, a, 52, y + 92, 50, BOLD, BONE);
    text(c, n, W - 52, y + 100, 76, BOLD, i === 1 && done ? GREEN : BONE, 'right');
  });
  // the Enable Backup switch
  const on = pr(t, A.newshots! - 0.1, A.newshots! + 0.15, ease.inOutCubic);
  card(980, 176);
  box(c, 46, 1028, 80, 80, 40, '#2a2d36');
  c.strokeStyle = APPBLUE; c.lineWidth = 8; c.beginPath(); c.arc(86, 1068, 20, t * 6 * on, t * 6 * on + Math.PI * 1.6); c.stroke();
  text(c, 'Enable Backup', 146, 1082, 40, BOLD, APPBLUE);
  box(c, 464, 1036, 108, 66, 33, on > 0.5 ? '#2ecc71' : '#44464f');
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(497 + 42 * on, 1069, 27, 0, TAU); c.fill();
}

export function backup(c: C, t: number, A: A, world: World) {
  U.scrim(c, 1240, 120, 620, 120, 0.9);
  const swap = A.skips! - 0.25;
  if (t < swap) headline(c, 'Your phone, to your server.', 1240, 138, 60, BLACK, BONE, t, A.phoneAt!, { tOut: swap, hi: 4 });
  else headline(c, 'Skips duplicates. Wi-Fi by default.', 1240, 138, 60, BLACK, BONE, t, swap);
  // callouts on the right of the server; they leave before the next point starts
  const back = 1 - pr(t, swap - 0.3, swap);
  const rows: [string, number, number][] = [['pick albums, turn on backup', A.pick!, 240], ['uploads when you open it', A.openApp! - 0.1, 324], ['...and periodically in the background', A.background! - 0.75, 408]];
  c.save(); c.globalAlpha *= back;
  rows.forEach(([s, at, y]) => chip(c, 1880, y, s, 36, { t, t0: at, align: 'right', fill: 'rgba(36,30,66,0.95)', col: BONE, line: BLUE }));
  c.save(); c.globalAlpha *= pr(t, A.background! - 0.3, A.background! - 0.1);
  const nw = tw('(your phone decides when)', MED, 34);
  box(c, 1856 - nw - 18, 446 - 8, nw + 36, 48, 14, 'rgba(12,10,20,0.92)');
  text(c, '(your phone decides when)', 1856, 472, 34, MED, BONE, 'right');
  c.restore();
  c.restore();
  U.illuCredit(c, 'after the Immich docs', 494, 1040);
  const [sx, sy] = world.project(world.server.position.x, world.server.position.y - 1.75, world.server.position.z);
  chip(c, sx, sy + 40, 'your server', 36, { fill: 'rgba(94,230,168,0.16)', col: GREEN, line: GREEN });
  if (t < swap) return;
  // a photo that is already there bounces off with a check
  const at = A.skips! - 0.2;
  const u = clamp((t - at) / 0.55), bounce = clamp((t - at - 0.55) / 0.55);
  const x = lerp(820, 1240, ease.inOutCubic(u)) - 140 * ease.outCubic(bounce), y = 590 - 110 * Math.sin(Math.PI * u) + 40 * ease.outCubic(bounce);
  if (t >= at) {
    c.save(); c.translate(x, y); c.rotate(-0.06 + 0.12 * bounce);
    print(c, K.dogsnow, 0, 0, 0, 230);
    c.restore();
    const ok = pr(t, A.duplicates! - 0.05, A.duplicates! + 0.3);
    if (ok > 0) {
      c.save(); c.translate(x, y + 126); c.scale(ob(ok), ob(ok));
      box(c, -250, -38, 500, 76, 38, 'rgba(12,10,20,0.94)', GREEN, 3);
      U.checkMark(c, -205, 0, 18, GREEN, 6, ok);
      text(c, 'already there: skipped', 26, 12, 36, BOLD, BONE, 'center');
      c.restore();
    }
  }
  const w = rise(t, A.byDefault! - 0.1);
  if (w.u > 0) {
    c.save(); c.translate(1730, 650 + 40 * (1 - w.a)); c.scale(w.s, w.s); c.globalAlpha *= w.a;
    box(c, -150, -130, 300, 270, 30, 'rgba(36,30,66,0.95)', BLUE, 3);
    U.wifi(c, 0, 22, 82 * (1 + 0.05 * Math.sin(t * 4)), APPBLUE, 13);
    text(c, 'Wi-Fi only', 0, 76, 44, BLACK, BONE, 'center');
    text(c, 'by default', 0, 120, 36, MED, ASH, 'center');
    c.restore();
  }
}

// ---------------------------------------------------------------- the timeline (line 7)
export function webChrome(c: C, t: number, q: string, qt0: number, active = 'Photos', slide = 1) {
  // the top bar and sidebar of the web app (recreated), sliding in
  const off = 1 - slide;
  c.fillStyle = '#0b0b0d'; c.fillRect(0, -128 * off, 1920, 128);
  c.fillRect(-372 * off, 128, 372, 952);
  c.save(); c.translate(0, -128 * off);
  U.flower(c, 62, 64, 24);
  text(c, 'immich', 100, 80, 46, BOLD, BONE);
  U.searchBar(c, 390, 28, 900, 72, q, t, qt0, 0.45);
  c.restore();
  c.save(); c.translate(-340 * off, 0);
  const items = ['Photos', 'Explore', 'Map', 'Sharing', 'Favorites', 'Albums', 'Archive', 'Trash'];
  items.forEach((s, i) => {
    const y = 172 + i * 76 + (i >= 4 ? 40 : 0);
    if (s === active) box(c, 16, y - 34, 300, 64, 32, 'rgba(173,203,250,0.16)');
    const col = s === active ? APPBLUE : '#c9c9d1';
    U.navIcon(c, s, 66, y - 3, col);
    text(c, s, 104, y + 8, 34, BOLD, col);
  });
  text(c, 'LIBRARY', 52, 172 + 4 * 76 - 14, 24, MONOB, '#77757f', 'left', 3);
  c.restore();
}

export function timelinePanel(c: C, t: number, A: A, world: World, rowsAt: (i: number) => { x: number; y: number; z: number; s: number }) {
  // the page slides in once the phone has left
  const slide = pr(t, A.tlAt! + 0.28, A.tlAt! + 0.62);
  webChrome(c, t, '', 1e9, 'Photos', slide);
  c.save(); c.globalAlpha *= slide;
  U.illuCredit(c, 'after the Immich docs');
  c.restore();
  // month headers above groups of four rows, the scrubber at the right (once the grid has landed)
  const months = ['December 2026', 'November 2026', 'October 2026', 'September 2026', 'August 2026', 'July 2026', 'June 2026', 'May 2026'];
  const landed = pr(t, A.tlAt! + 1.05, A.tlAt! + 1.35);
  c.save(); c.globalAlpha *= landed;
  for (let g = 0; g < 8; g++) {
    const i = g * 4 * 8;
    const p = rowsAt(i);
    const [, y] = world.project(p.x, p.y + p.s * 0.39, p.z);
    if (y < 150 || y > 940) continue;
    text(c, months[g]!, 392, y - 10, 36, BOLD, BONE);
  }
  c.restore();
  const [, ph] = [0, 940];
  const u = clamp((t - A.everything!) / 4.2);
  c.save(); c.globalAlpha *= slide;
  c.fillStyle = 'rgba(157,153,187,0.35)'; c.fillRect(1868, 170, 6, ph - 200);
  box(c, 1840, 170 + u * 620, 62, 40, 20, APPBLUE);
  text(c, '2026', 1871, 198 + u * 620, 22, BOLD, '#0d1b33', 'center');
  c.restore();
  // one raw file and one live photo, ringed and tagged as they are named
  const badge = (i: number, s: string, at: number) => {
    if (t < at) return;
    const p = rowsAt(i);
    const [x0, y0] = world.project(p.x - p.s / 2, p.y + p.s * 0.375, p.z);
    const [x1, y1] = world.project(p.x + p.s / 2, p.y - p.s * 0.375, p.z);
    if (y1 < 170 || y0 > 930) return;
    const col = s === 'RAW' ? AMBER : GREEN, k = pr(t, at, at + 0.25);
    c.strokeStyle = col; c.lineWidth = 6;
    c.beginPath(); c.roundRect(x0 - 3 - 14 * (1 - k), y0 - 3 - 14 * (1 - k), x1 - x0 + 6 + 28 * (1 - k), y1 - y0 + 6 + 28 * (1 - k), 8); c.stroke();
    chip(c, x0 + 18, y0 + 22, s, 30, { t, t0: at, align: 'left', fill: 'rgba(12,10,20,0.95)', col, line: col, fam: MONOB });
  };
  badge(35, 'RAW', A.raw! - 0.05);
  badge(44, 'LIVE', A.live! - 0.05);
}

// ---------------------------------------------------------------- faces (line 8)
function face(c: C, kind: number, v: number, x: number, y: number, r: number, ring: string) {
  c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
  drawScene(c, kind, v, x - r * 2.1, y - r * 1.2, r * 4.2, r * 3.08);
  c.restore();
  c.strokeStyle = ring; c.lineWidth = 6; c.beginPath(); c.arc(x, y, r + 3, 0, TAU); c.stroke();
}

export function faces(c: C, t: number, A: A) {
  U.scrim(c, 960, 110, 700, 120, 0.92);
  const swap = A.name! - 0.1;
  if (t < swap) headline(c, 'Faces become people.', 960, 128, 68, BLACK, BONE, t, A.facesAt!, { tOut: swap, hi: 2 });
  else headline(c, 'Name a face, then search it.', 960, 128, 68, BLACK, BONE, t, swap, { hi: 4 });
  const xs = [330, 750, 1170, 1590];
  const kinds = [K.grandma, K.dad, K.mom, K.kid];
  const names = ['Grandma', 'Dad', 'Mom', 'Ana'];
  const search = pr(t, A.search! - 0.15, A.search! + 0.35);
  kinds.forEach((kind, j) => {
    const at = A.groups! - 0.1 + j * 0.12;
    const k = ob((t - at) / 0.4);
    if (k <= 0) return;
    c.save(); c.globalAlpha *= j === 0 ? 1 : 1 - 0.7 * search;
    c.translate(xs[j]!, 300); c.scale(k, k);
    face(c, kind, 0, 0, 0, 100, j === 0 && t >= A.grandma! - 0.1 ? AMBER : 'rgba(247,242,232,0.85)');
    // the name field
    const named = j === 0 ? clamp((snapT(t) - (A.grandma! - 0.05)) / 0.4) : 0;
    const label = named > 0 ? names[0]!.slice(0, Math.max(1, Math.round(named * 7))) : j === 0 && t >= A.name! - 0.1 ? '|' : 'Add a name';
    box(c, -140, 122, 280, 62, 31, 'rgba(12,10,20,0.92)', j === 0 && t >= A.name! - 0.1 ? APPBLUE : 'rgba(157,153,187,0.6)', 3);
    text(c, label, 0, 164, 36, BOLD, named > 0 ? BONE : APPBLUE, 'center');
    c.restore();
  });
  // what the search brings back: photos of her (the face piles clear for them: main.ts)
  for (let i = 0; i < 4; i++) {
    const at = A.search! + 0.2 + i * 0.07;
    const k = ob((t - at) / 0.35);
    if (k <= 0) continue;
    c.save(); c.translate(480 + i * 320, 615); c.scale(k, k); c.rotate((i - 1.5) * 0.025);
    print(c, K.grandma, i, 0, 0, 300);
    c.restore();
  }
  if (t >= A.search! - 0.45) U.illuCredit(c, 'after the Immich docs');
  if (t >= A.search! - 0.45) {
    // the real way to find someone: the search options' People filter (pick the face), after the docs screenshot
    const a = pr(t, A.search! - 0.45, A.search! - 0.25);
    c.save(); c.globalAlpha *= a; c.translate(0, (1 - a) * 30 - 66);
    box(c, 420, 846, 1080, 116, 30, 'rgba(33,33,36,0.98)', 'rgba(173,203,250,0.55)', 3);
    text(c, 'People', 458, 918, 38, BOLD, BONE);
    box(c, 610, 870, 420, 68, 34, '#1d2735', 'rgba(157,153,187,0.5)', 2);
    U.magnifier(c, 648, 904, 16, '#8a8a93', 3.5);
    const q = 'Grandma', n = Math.floor(q.length * clamp((snapT(t) - (A.search! - 0.38)) / 0.3) + 1e-6);
    text(c, n > 0 ? q.slice(0, n) : 'Filter people', 680, 915, 32, n > 0 ? BOLD : MED, n > 0 ? BONE : '#8a8a93');
    const tick = pr(t, A.search! - 0.08, A.search! + 0.08);
    face(c, K.grandma, 0, 1110, 904, 42, tick > 0.5 ? APPBLUE : 'rgba(157,153,187,0.6)');
    if (tick > 0) {
      c.fillStyle = APPBLUE; c.beginPath(); c.arc(1146, 872, 18 * ob(tick), 0, TAU); c.fill();
      U.checkMark(c, 1146, 872, 8, '#0d1b33', 4, tick);
    }
    const press = 1 - 0.08 * Math.max(0, 1 - Math.abs(t - (A.search! + 0.12)) / 0.14);
    c.save(); c.translate(1346, 904); c.scale(press, press); box(c, -112, -34, 224, 68, 34, APPBLUE); text(c, 'Search', 0, 12, 34, BOLD, '#0d1b33', 'center'); c.restore();
    c.restore();
  }
}

// ---------------------------------------------------------------- map and memories (line 9)
/** a night map in the video's colours (generic: no real places), edges faded into the background */
export function mapDraw(c: C) {
  const W = 1400, H = 900;
  c.fillStyle = '#1c1b33'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#12233f'; c.beginPath(); c.moveTo(1400, 0); c.lineTo(1400, 900); c.lineTo(980, 900); c.bezierCurveTo(1080, 700, 930, 560, 1070, 420); c.bezierCurveTo(1180, 300, 1080, 140, 1180, 0); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(124,155,255,0.35)'; c.lineWidth = 4; c.stroke();
  c.fillStyle = '#1d2c35';
  for (const [x, y, rx, ry] of [[240, 200, 170, 120], [760, 160, 120, 90], [420, 700, 200, 120], [860, 640, 90, 70]] as const) { c.beginPath(); c.ellipse(x, y, rx, ry, 0.3, 0, TAU); c.fill(); }
  c.fillStyle = '#35324e';
  for (const [x, y, s] of [[150, 130, 90], [260, 190, 70], [330, 110, 60]] as const) { c.beginPath(); c.moveTo(x - s, y + s * 0.5); c.lineTo(x, y - s * 0.7); c.lineTo(x + s, y + s * 0.5); c.closePath(); c.fill(); }
  c.strokeStyle = '#3b3a66'; c.lineWidth = 16; c.lineCap = 'round';
  const road = (pts: number[]) => { c.beginPath(); c.moveTo(pts[0]!, pts[1]!); for (let i = 2; i < pts.length; i += 4) c.quadraticCurveTo(pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!); c.stroke(); };
  road([0, 480, 300, 380, 560, 470, 800, 560, 1030, 470]);
  road([520, 0, 470, 260, 560, 470, 650, 700, 560, 900]);
  c.strokeStyle = '#b8894a'; c.lineWidth = 20; road([0, 780, 380, 760, 700, 600, 960, 470, 1200, 0]);
  c.strokeStyle = '#34325a'; c.lineWidth = 6;
  for (let i = 0; i < 60; i++) { const x = hash(i, 81) * 1000, y = hash(i, 82) * 900; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (hash(i, 83) - 0.5) * 180, y + (hash(i, 84) - 0.5) * 180); c.stroke(); }
  // little lit windows: towns at night
  for (let i = 0; i < 420; i++) {
    const [tx, ty] = [[260, 560], [690, 380], [900, 760], [1000, 200], [520, 140]][i % 5]!;
    c.fillStyle = hash(i, 87) > 0.4 ? 'rgba(255,200,120,0.85)' : 'rgba(150,180,255,0.7)';
    c.fillRect(tx! + (hash(i, 85) - 0.5) * 170 * hash(i, 88), ty! + (hash(i, 86) - 0.5) * 130 * hash(i, 89), 4, 4);
  }
  // fade the edges so the map sinks into the dark
  for (const [x0, y0, x1, y1] of [[0, 0, 0, 110], [0, 900, 0, 800], [0, 0, 140, 0], [1400, 0, 1280, 0]] as const) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(12,10,20,1)'); g.addColorStop(1, 'rgba(12,10,20,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
}

export function mapPanel(c: C, t: number, A: A, pinsScreen: [number, number][]) {
  // a left-aligned two-line lockup, in the free corner above the map
  U.scrim(c, 420, 250, 620, 190, 0.92);
  const swap = A.memories! - 0.15;
  if (t < swap) {
    headline(c, 'Your trips', 96, 210, 88, BLACK, BONE, t, A.mapAt!, { align: 'left', tOut: swap });
    headline(c, 'on a map.', 96, 306, 88, BLACK, AMBER, t, A.mapAt! + 0.12, { align: 'left', tOut: swap });
  } else {
    headline(c, 'Memories', 96, 210, 88, BLACK, AMBER, t, swap, { align: 'left' });
    headline(c, 'from years past.', 96, 306, 88, BLACK, BONE, t, swap + 0.12, { align: 'left' });
  }
  pinsScreen.forEach(([x, y], j) => {
    const k = ob((t - A.land! - j * 0.12) / 0.35);
    if (k <= 0) return;
    // a pulse rolls from pin to pin
    const beat = (((t - A.land!) / 1.5 - j / 5) % 1 + 1) % 1;
    if (beat < 0.5) {
      c.strokeStyle = `rgba(173,203,250,${0.8 * (1 - beat / 0.5)})`; c.lineWidth = 5;
      c.beginPath(); c.arc(x, y - 108, 48 + beat * 90, 0, TAU); c.stroke();
    }
    // count clusters, as the app's map shows them
    c.save(); c.translate(x, y - 108); c.scale(k * 1.45, k * 1.45);
    c.fillStyle = 'rgba(12,10,20,0.35)'; c.beginPath(); c.arc(0, 4, 34, 0, TAU); c.fill();
    c.fillStyle = '#4250af'; c.beginPath(); c.arc(0, 0, 32, 0, TAU); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.stroke();
    text(c, String([4, 3, 5, 3, 2][j]), 0, 12, 34, BOLD, '#ffffff', 'center');
    c.restore();
  });
  // the memories stack
  const m = rise(t, A.memories! - 0.1);
  if (m.u > 0) {
    c.save(); c.translate(1600, 800 + (1 - ease.outCubic(m.u)) * 160); c.scale(m.s, m.s); c.globalAlpha *= m.a;
    for (let i = 2; i >= 0; i--) {
      c.save(); c.translate(i * 26 - 26, -i * 14); c.rotate((i - 1) * 0.07 + 0.02 * Math.sin(t * 1.6 + i));
      print(c, [K.sunset, K.beach, K.tree][i]!, i, 0, 0, 330);
      c.restore();
    }
    box(c, -200, 70, 400, 72, 36, 'rgba(12,10,20,0.94)', AMBER, 3);
    text(c, '2 years ago', 0, 117, 38, BLACK, AMBER, 'center');
    c.restore();
  }
}

// ---------------------------------------------------------------- family (line 10)
export function family(c: C, t: number, A: A) {
  U.scrim(c, 960, 110, 660, 120, 0.92);
  headline(c, 'Everyone gets an account.', 960, 128, 68, BLACK, BONE, t, A.famAt!, { hi: 3 });
  const xs = [430, 960, 1490];
  const who: [number, string, string][] = [[K.mom, 'Mom', '#F2A2C0'], [K.dad, 'Dad', '#8FB8F0'], [K.kid, 'Ana', '#FFD166']];
  who.forEach(([kind, name, col], j) => {
    const k = ob((t - A.family! - j * 0.12) / 0.4);
    if (k <= 0) return;
    c.save(); c.translate(xs[j]!, 300 + 6 * Math.sin(t * 2 + j * 2)); c.scale(k, k);
    face(c, kind, 1, 0, 0, 84, col);
    chip(c, 0, 126, `${name}'s library`, 36, { fill: 'rgba(12,10,20,0.92)', col: BONE, line: col });
    c.restore();
  });
  const s = pr(t, A.family! + 0.7, A.family! + 1.15);
  if (s > 0) {
    // the lines start under each library's photos (never across them)
    c.strokeStyle = 'rgba(173,203,250,0.8)'; c.lineWidth = 4; c.setLineDash([10, 12]); c.lineDashOffset = -60 * t;
    xs.forEach((x) => { c.beginPath(); c.moveTo(x, 735); c.lineTo(lerp(x, 960, s), lerp(735, 852, s)); c.stroke(); });
    c.setLineDash([]); c.lineDashOffset = 0;
    // photos travel from each library into the shared album
    const travel = pr(t, A.shared! - 0.1, A.shared! + 0.2);
    if (travel > 0) {
      xs.forEach((x, j) => {
        const u = (((t - A.shared!) * 0.75 + j / 3) % 1 + 1) % 1;
        c.save(); c.globalAlpha *= travel * clamp(u / 0.15) * clamp((1 - u) / 0.15);
        print(c, [K.snowman, K.tree, K.cake][j]!, j, lerp(x, 960, u), lerp(752, 852, u), 80, { shadow: 0 });
        c.restore();
      });
    }
  }
  const al = rise(t, A.shared! - 0.2);
  if (al.u > 0) {
    c.save(); c.translate(960, 892); c.scale(al.s, al.s); c.globalAlpha *= al.a;
    box(c, -300, -48, 600, 96, 48, 'rgba(36,30,66,0.97)', APPBLUE, 3);
    text(c, 'Shared album: Winter holidays', 0, 13, 36, BOLD, BONE, 'center');
    c.restore();
  }
}

// ---------------------------------------------------------------- the question (line 11)
export function question(c: C, t: number, A: A) {
  // the words sit high; the vortex keeps the lower middle
  U.scrim(c, 960, 370, 900, 300, 0.93 * (1 - pr(t, A.numAt! - 0.3, A.numAt!, (x) => x)));
  headline(c, 'How does a description', 960, 300, 96, BLACK, BONE, t, A.so! - 0.1, { tOut: A.numAt! - 0.2 });
  headline(c, 'find a photo?', 960, 430, 130, BLACK, AMBER, t, A.find! - 0.1, { tOut: A.numAt! - 0.17 });
  // the swarm collapses into one photo: the one we are about to turn into numbers
  const k = pr(t, A.numAt! - 0.2, A.numAt!, ease.outBack);
  if (k > 0) print(c, K.dogsnow, 1, 960, 540, 520 * k);
}

// ---------------------------------------------------------------- numbers (lines 12-13)
/** clusters of the embedding space: centre (3D, relative), label, colour */
export const CLUSTERS: { p: [number, number, number]; name: string; col: string; kinds: number[] }[] = [
  { p: [1.2, 0.5, 0.35], name: 'dogs in snow', col: '#7C9BFF', kinds: [K.dogsnow] },
  { p: [-1.6, 0.4, -0.3], name: 'cake and food', col: '#FF8FB1', kinds: [K.cake, K.food] },
  { p: [-0.9, -0.95, 0.9], name: 'faces', col: '#FFD166', kinds: [K.grandma, K.dad, K.mom, K.kid] },
  { p: [1.45, -0.85, -0.7], name: 'beaches and hills', col: '#5EE6A8', kinds: [K.beach, K.mountain, K.sunset] },
  { p: [-0.55, 1.3, -0.9], name: 'winter nights', col: '#C9A0FF', kinds: [K.snowman, K.tree, K.fireworks, K.city] },
];

export interface Dot { x: number; y: number; z: number; col: string; hit: number; kind: number; v: number; photo: boolean }
/** the 3D points of the embedding cloud (deterministic): every fourth one (and the matches) shows its photo */
export function cloudPoints(): Dot[] {
  const out: Dot[] = [];
  CLUSTERS.forEach((cl, k) => {
    for (let i = 0; i < 34; i++) {
      const g = (s: number) => (hash(i, k, s) + hash(i, k, s + 11) + hash(i, k, s + 23) - 1.5) * 0.42;
      const hit = k === 0 && i < 6 ? i + 1 : 0;
      out.push({ x: cl.p[0] + g(1), y: cl.p[1] + g(2), z: cl.p[2] + g(3), col: cl.col, hit, kind: cl.kinds[i % cl.kinds.length]!, v: i % 4, photo: hit > 0 || i % 4 === 0 });
    }
  });
  return out;
}
/** project a cloud point: rotate about the vertical axis, simple perspective */
export function proj(p: { x: number; y: number; z: number }, a: number, cx: number, cy: number, s: number): [number, number, number] {
  const ca = Math.cos(a), sa = Math.sin(a);
  const x = p.x * ca - p.z * sa, z = p.x * sa + p.z * ca;
  const k = 4.6 / (4.6 - z);
  return [cx + x * s * k, cy - p.y * s * k, k];
}

const thumbs = new Map<string, HTMLCanvasElement>();
/** a small print drawn once and reused (the cloud shows dozens per frame) */
function thumb(kind: number, v: number) {
  const key = `${kind}.${v}`;
  let cv = thumbs.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = 160; cv.height = 120;
    print(cv.getContext('2d')!, kind, v, 80, 60, 160, { shadow: 0 });
    thumbs.set(key, cv);
  }
  return cv;
}

export function numbers(c: C, t: number, A: A, pts: Dot[]) {
  // a soft ground that fades in over the collapsing swarm and out again before the next beat (no cut to black)
  const ground = pr(t, A.numAt!, A.numAt! + 0.45, (x) => x) * (1 - pr(t, A.ocrAt! - 0.3, A.ocrAt!, (x) => x));
  c.save(); c.globalAlpha = 0.55 * ground; c.fillStyle = '#0C0A14'; c.fillRect(0, 0, 1920, 1080); c.restore();
  const swap = A.your13! - 0.1, l13 = t >= swap;
  U.scrim(c, 960, 100, 800, 110, 0.92);
  if (!l13) headline(c, 'Each photo becomes numbers.', 960, 118, 68, BLACK, BONE, t, A.it!, { tOut: swap, hi: 3 });
  else headline(c, 'Words become numbers too.', 960, 118, 68, BLACK, BONE, t, swap, { hi: 2 });
  const cx = 1230, cy = 540, s = 250;
  // a gentle turn that never brings two groups on top of each other
  const rot = 0.05 + 0.3 * Math.sin((t - A.it!) * 0.55);
  // the hero photo turning into numbers; it slides left from where the swarm collapsed
  const hero = (tt: number): [number, number, number] => {
    const slide = pr(tt, A.numAt! + 0.05, A.numAt! + 0.6, ease.inOutCubic);
    return [lerp(960, 340, slide), lerp(540, 420, slide), lerp(520, 420, slide)];
  };
  if (!l13) {
    c.save(); c.globalAlpha *= 1 - pr(t, swap - 0.25, swap, (x) => x);
    const [hx, hy, hw] = hero(t);
    print(c, K.dogsnow, 1, hx, hy, hw);
    const a = pr(t, A.numbers! - 0.35, A.numbers! + 0.05);
    U.arrow(c, 340, 600, 340, 668, APPBLUE, 8, a);
    const v = pr(t, A.numbers! - 0.1, A.numbers! + 0.8, (x) => x);
    if (v > 0) U.vector(c, 130, 692, 420, 150, 3, v, APPBLUE, 16);
    chip(c, 340, 884, "what's in it, as numbers", 36, { t, t0: A.numbers! + 0.2, fill: 'rgba(36,30,66,0.95)', col: BONE, line: BLUE });
    c.restore();
  } else {
    U.searchBar(c, 80, 330, 560, 76, 'dog in the snow', snapT(t), A.words! - 0.25, 0.6);
    const a = pr(t, A.become!, A.become! + 0.3);
    U.arrow(c, 360, 420, 360, 488, APPBLUE, 8, a);
    const v = pr(t, A.become! + 0.1, A.numbers2! + 0.1, (x) => x);
    if (v > 0) U.vector(c, 150, 512, 420, 150, 5, v, APPBLUE, 16);
  }
  // the cloud: each photo flies out of the hero to its place; alike ones end up near each other
  const born = A.numAt!;
  const q = (tt: number) => pr(tt, A.closest! - 0.55, A.closest! + 0.1, ease.inOutCubic);
  const hitK = l13 ? pr(t, A.closest! - 0.05, A.closest! + 0.35) : 0;
  const glowIn = pr(t, born + 0.6, born + 1.3);
  if (glowIn > 0) {
    for (const cl of CLUSTERS) {
      const [gx, gy, gk] = proj({ x: cl.p[0], y: cl.p[1], z: cl.p[2] }, rot, cx, cy, s);
      const dim = 1 - 0.6 * hitK * (cl === CLUSTERS[0] ? 0 : 1);
      const g = c.createRadialGradient(gx, gy, 0, gx, gy, 170 * gk);
      g.addColorStop(0, cl.col); g.addColorStop(1, 'rgba(12,10,20,0)');
      c.save(); c.globalAlpha *= 0.22 * glowIn * dim; c.fillStyle = g; c.fillRect(gx - 180 * gk, gy - 180 * gk, 360 * gk, 360 * gk); c.restore();
      // a thin ring marks each group (no text: smart search makes no labels)
      c.save(); c.globalAlpha *= 0.7 * glowIn * dim; c.strokeStyle = cl.col; c.lineWidth = 3;
      c.beginPath(); c.arc(gx, gy, 138 * gk, -Math.PI / 2, -Math.PI / 2 + TAU * glowIn); c.stroke(); c.restore();
    }
  }
  const order = pts.map((p, i) => ({ p, i, xyk: proj(p, rot, cx, cy, s) })).sort((a, b) => a.xyk[2] - b.xyk[2]);
  // the query as a point: it connects to its nearest neighbours (drawn under the thumbnails)
  const target = { x: 1.2, y: 0.55, z: 0.3 };
  const [tx, ty, tk] = proj(target, rot, cx, cy, s);
  if (l13 && hitK > 0) {
    c.strokeStyle = 'rgba(173,203,250,0.9)'; c.lineWidth = 3;
    for (const o of order) if (o.p.hit > 0) { c.beginPath(); c.moveTo(tx, ty); c.lineTo(lerp(tx, o.xyk[0], hitK), lerp(ty, o.xyk[1], hitK)); c.stroke(); }
  }
  const alpha = c.globalAlpha;
  for (const { p, i, xyk } of order) {
    const t0 = born + 0.7 * hash(i, 71), u = ease.inOutCubic(clamp((t - t0) / 0.55));
    if (u <= 0) continue;
    const [ox, oy] = hero(t0);
    const x = lerp(ox, xyk[0], u), y = lerp(oy, xyk[1], u);
    const near = p.hit > 0 ? hitK : 0;
    c.globalAlpha = alpha * (0.45 + 0.55 * clamp((xyk[2] - 0.75) * 2)) * (1 - 0.65 * hitK * (p.hit > 0 ? 0 : 1));
    if (p.photo) {
      const w = 58 * xyk[2] * u * (1 + 0.6 * near), h = w * 0.75;
      c.drawImage(thumb(p.kind, p.v), x - w / 2, y - h / 2, w, h);
      c.strokeStyle = near > 0 ? BONE : p.col; c.lineWidth = near > 0 ? 3 : 2; c.strokeRect(x - w / 2, y - h / 2, w, h);
    } else { c.fillStyle = p.col; c.beginPath(); c.arc(x, y, 7 * xyk[2] * u, 0, TAU); c.fill(); }
  }
  c.globalAlpha = alpha;
  // the FAQ: smart search makes no tags or labels; the point is only that alike photos end up near each other
  const together = pr(t, born + 0.9, born + 1.3) * (1 - pr(t, A.closest! - 0.9, A.closest! - 0.65));
  if (together > 0) {
    c.save(); c.globalAlpha *= together;
    chip(c, 760, 208, 'similar photos sit close together', 36, { fill: 'rgba(12,10,20,0.9)', col: BONE, line: APPBLUE });
    c.restore();
  }
  if (!l13) return;
  // the query ring leaves its vector and flies to its place, labelled
  const at = (tt: number): [number, number] => [lerp(612, tx, q(tt)), lerp(587, ty, q(tt))];
  const pop = ob((t - (A.closest! - 0.75)) / 0.3);
  if (pop > 0) {
    c.save(); c.fillStyle = BONE;
    const [qx, qy] = at(t);
    c.globalAlpha = alpha; c.strokeStyle = BONE; c.lineWidth = 6; c.beginPath(); c.arc(qx, qy, 14 * tk * pop, 0, TAU); c.stroke();
    c.globalAlpha = alpha * 0.25; c.beginPath(); c.arc(qx, qy, 36 * tk * pop * (1 + 0.15 * Math.sin(t * 9)), 0, TAU); c.fill();
    c.globalAlpha = alpha * pop;
    box(c, qx + 24, qy - 62, tw('your words', BOLD, 36) + 36, 56, 28, 'rgba(12,10,20,0.92)', APPBLUE, 2);
    text(c, 'your words', qx + 42, qy - 22, 36, BOLD, BONE);
    c.restore();
  }
  // the matches come back as photos, and stay
  for (let i = 0; i < 4; i++) {
    const k = ob((t - (A.closest! + 0.3 + i * 0.08)) / 0.4);
    if (k <= 0) continue;
    c.save(); c.translate(400 + i * 250, 834); c.scale(k, k);
    print(c, K.dogsnow, i, 0, 0, 230);
    c.restore();
  }
}

// ---------------------------------------------------------------- reading text (line 14)
export function ocr(c: C, t: number, A: A) {
  // a left-aligned lockup over the search, the sign on the right
  U.scrim(c, 420, 280, 620, 200, 0.92);
  headline(c, 'It reads the words', 96, 250, 74, BLACK, BONE, t, A.ocrAt!, { align: 'left' });
  headline(c, 'in your pictures.', 96, 336, 74, BLACK, AMBER, t, A.ocrAt! + 0.14, { align: 'left' });
  const sign = rise(t, A.even! - 0.3);
  const cx = 1320, cy = 540, w = 880;
  // boxes around the found words (sign coordinates on the 240 x 176 stage, widths measured like the sign draws them)
  const b = w * 0.032, iw = w - 2 * b, ih = (w * 3) / 4 - 2 * b;
  const X = (u: number) => -w / 2 + b + (u / 240) * iw, Y = (v: number) => -(w * 3) / 8 + b + (v / 176) * ih;
  c.save(); c.translate(cx, cy + 40 * (1 - sign.a)); c.scale(sign.s, sign.s); c.rotate(-0.015); c.globalAlpha *= sign.a;
  // push in on the found word
  const zoom = 1 + 0.07 * pr(t, A.inside! + 0.3, A.v4At!, ease.inOutQuad);
  c.translate(X(120), Y(82)); c.scale(zoom, zoom); c.translate(-X(120), -Y(82));
  print(c, K.sign, 0, 0, 0, w);
  const hit = Math.max(0, 1 - Math.abs(t - (A.inside! + 0.4)) / 0.25);
  const boxAt = (u0: number, v0: number, u1: number, v1: number, at: number) => {
    const s = pr(t, at, at + 0.3);
    if (s <= 0) return;
    c.save(); c.globalAlpha *= s;
    c.strokeStyle = GREEN; c.lineWidth = 6 + 6 * hit;
    c.fillStyle = `rgba(94,230,168,${0.14 + 0.18 * hit})`;
    c.beginPath(); c.roundRect(X(u0) - 6 * hit, Y(v0) - 6 * hit, (X(u1) - X(u0)) * s + 12 * hit, Y(v1) - Y(v0) + 12 * hit, 10); c.fill(); c.stroke();
    c.restore();
  };
  const w1 = tw('HOT COCOA', BLACK, 30), w2 = tw('STALL 7', BOLD, 17);
  boxAt(120 - w1 / 2 - 4, 68, 120 + w1 / 2 + 4, 96, A.read! - 0.05);
  boxAt(120 - w2 / 2 - 4, 99, 120 + w2 / 2 + 4, 117, A.text! - 0.05);
  c.restore();
  U.searchBar(c, 90, 500, 520, 80, 'cocoa', snapT(t), A.inside! - 0.1, 0.35);
  chip(c, 350, 626, 'search type: OCR', 36, { t, t0: A.inside! - 0.1, fill: 'rgba(36,30,66,0.95)', col: APPBLUE, line: APPBLUE });
  chip(c, 350, 720, 'found in the picture', 36, { t, t0: A.inside! + 0.3, fill: 'rgba(94,230,168,0.16)', col: GREEN, line: GREEN });
}

// ---------------------------------------------------------------- version 4 (line 15)
export function v4(c: C, t: number, A: A) {
  // as the catch arrives the three tiles shrink into the spot where the server comes up
  const away = ease.inCubic(clamp((t - (A.catchAt! - 0.35)) / 0.35));
  c.save(); c.globalAlpha *= 1 - away;
  U.scrim(c, 960, 150, 700, 150, 0.92);
  headline(c, 'New in version 4', 960, 176, 76, BLACK, BONE, t, A.v4At!, { hi: 3 });
  c.restore();
  // three cards wait dimmed (icon and name) and each lights up as it is named
  const tile = (i: number, x: number, at: number, title: string, sub: string, col: string, icon: (idle: number) => void, sub2?: string) => {
    const deal = rise(t, A.v4At! + 0.05 + i * 0.1);
    if (deal.u <= 0) return;
    const lit = pr(t, at - 0.12, at + 0.15);
    const bump = 1 + 0.08 * Math.max(0, 1 - Math.abs(t - (at + 0.08)) / 0.22);
    const y = 540 + 7 * Math.sin(t * 1.8 + i * 2.1) + 60 * (1 - deal.a);
    // each tile turns in like a card and gives a little nod as it lights
    const turn = (0.15 + 0.85 * ease.outCubic(deal.u)) * (1 - 0.07 * Math.sin(Math.PI * clamp((t - at + 0.05) / 0.35)));
    const k = deal.s * bump * (1 - 0.9 * away);
    c.save(); c.translate(lerp(x, 1458, away), lerp(y, 560, away)); c.scale(k * turn, k); c.globalAlpha *= deal.a * (1 - 0.5 * away);
    if (lit > 0) {
      const g = c.createRadialGradient(0, 0, 60, 0, 0, 430);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(12,10,20,0)');
      c.save(); c.globalAlpha *= 0.3 * lit; c.fillStyle = g; c.fillRect(-430, -430, 860, 860); c.restore();
    }
    // a slab: the tile has a thick side facing away from the light
    c.fillStyle = 'rgba(7,5,16,0.92)'; c.beginPath(); c.roundRect(-244, -230, 520, 500, 36); c.fill();
    box(c, -260, -250, 520, 500, 36, 'rgba(28,24,52,0.97)', lit > 0.5 ? col : 'rgba(157,153,187,0.45)', lit > 0.5 ? 5 : 3);
    // the face (icon and words) shows once the card has turned far enough to read
    const face = clamp((turn - 0.55) / 0.3);
    c.save(); c.globalAlpha *= (0.5 + 0.5 * lit) * face;
    c.save(); c.translate(0, -90); icon(t - at); c.restore();
    text(c, title, 0, 100, 52, BLACK, BONE, 'center');
    c.restore();
    c.save(); c.globalAlpha *= lit * face;
    text(c, sub, 0, 164, Math.min(34, (34 * 484) / tw(sub, MED, 34)), MED, col, 'center');
    if (sub2) text(c, sub2, 0, 212, 36, BOLD, BONE, 'center');
    c.restore();
    c.restore();
  };
  tile(0, 400, A.passkeys!, 'Passkeys', 'sign in without a password', APPBLUE, (dt) => {
    c.rotate(-0.16 * Math.sin(Math.max(0, dt) * 2.4));
    c.strokeStyle = APPBLUE; c.lineWidth = 16; c.lineCap = 'round';
    c.beginPath(); c.arc(-50, 0, 44, 0, TAU); c.stroke();
    c.beginPath(); c.moveTo(-6, 0); c.lineTo(100, 0); c.moveTo(64, 0); c.lineTo(64, 34); c.moveTo(92, 0); c.lineTo(92, 24); c.stroke();
  });
  tile(1, 960, A.notifications!, 'Notifications', 'to 200+ services (Apprise)', AMBER, (dt) => {
    // the bell rings again every 1.6 s
    const r = ((Math.max(0, dt) % 1.6) + 1.6) % 1.6;
    c.fillStyle = AMBER; c.save(); c.rotate(0.24 * Math.sin(r * 14) * Math.exp(-r * 2.6));
    c.beginPath(); c.moveTo(-70, 50); c.quadraticCurveTo(-52, 30, -52, -6); c.quadraticCurveTo(-52, -68, 0, -72); c.quadraticCurveTo(52, -68, 52, -6); c.quadraticCurveTo(52, 30, 70, 50); c.closePath(); c.fill();
    c.beginPath(); c.arc(0, 68, 15, 0, TAU); c.fill(); c.restore();
  });
  tile(2, 1520, A.optional! - 0.5, 'FUTO Backups', 'optional cloud · free in beta', GREEN, (dt) => {
    U.cloudGlyph(c, 0, 6, 1.1, GREEN, 'rgba(94,230,168,0.14)');
    const up = 10 * ((Math.max(0, dt) * 1.1) % 1);
    c.strokeStyle = GREEN; c.lineWidth = 12; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, 30 - up); c.lineTo(0, -22 - up); c.moveTo(-22, 0 - up); c.lineTo(0, -22 - up); c.lineTo(22, 0 - up); c.stroke();
  }, 'paid later');
}

// ---------------------------------------------------------------- the catch (lines 16-17)
export function catchCard(c: C, t: number, A: A, world: World) {
  const s = ob((t - A.catch!) / 0.35);
  if (s > 0) {
    c.save(); c.translate(420, 170); c.rotate(-0.07); c.scale(lerp(1.6, 1, clamp((t - A.catch!) / 0.14)), lerp(1.6, 1, clamp((t - A.catch!) / 0.14)));
    box(c, -250, -70, 500, 140, 18, 'rgba(12,10,20,0.95)', RED, 9);
    text(c, 'THE CATCH', 0, 26, 74, BLACK, RED, 'center', 3);
    c.restore();
  }
  const [sx, sy] = world.project(world.server.position.x, world.server.position.y - 1.75, world.server.position.z);
  // the server pulses as each requirement is ticked off
  const ticks = [A.stays! - 0.15, A.docker! - 0.05, A.docker! + 0.2];
  const pulse = ticks.reduce((m, at) => Math.max(m, Math.sin(Math.PI * clamp((t - at - 0.1) / 0.5))), 0);
  if (pulse > 0) {
    const [gx, gy] = world.project(world.server.position.x, world.server.position.y, world.server.position.z);
    const g = c.createRadialGradient(gx, gy, 40, gx, gy, 340);
    g.addColorStop(0, `rgba(255,120,130,${0.34 * pulse})`); g.addColorStop(1, 'rgba(255,120,130,0)');
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(gx - 340, gy - 340, 680, 680); c.restore();
  }
  chip(c, sx, sy + 40, "you're the admin now", 38, { t, t0: A.admin! - 0.1, fill: 'rgba(58,14,28,0.96)', col: '#FFD9DC', line: RED });
  const rows: [string, number][] = [['a machine that stays on', ticks[0]!], ['Docker, ideally Linux', ticks[1]!], ['at least 6 GB of RAM', ticks[2]!]];
  rows.forEach(([label, at], i) => {
    const k = ob((t - at) / 0.35);
    if (k <= 0) return;
    const y = 380 + i * 140;
    const beat = i === 2 ? 1 + 0.045 * Math.max(0, Math.sin((t - A.six!) * 8)) * (t > A.six! && t < A.six! + 1.2 ? 1 : 0) : 1;
    c.save(); c.translate(140 + (1 - k) * -60, y); c.scale(beat, beat); c.globalAlpha *= clamp(k);
    c.fillStyle = 'rgba(52,10,22,0.95)'; c.beginPath(); c.roundRect(9, -42, 760, 104, 24); c.fill();
    box(c, 0, -52, 760, 104, 24, 'rgba(28,24,52,0.97)', 'rgba(255,93,108,0.6)', 3);
    box(c, 26, -30, 60, 60, 14, 'rgba(255,93,108,0.16)', RED, 3);
    U.checkMark(c, 56, 0, 16, RED, 6, pr(t, at + 0.1, at + 0.4));
    text(c, label, 120, 17, 48, BOLD, BONE);
    // the RAM fills to six blocks as '6 GB' is said
    if (i === 2) for (let k6 = 0; k6 < 6; k6++) {
      const f = pr(t, A.six! - 0.1 + k6 * 0.13, A.six! + 0.05 + k6 * 0.13);
      box(c, 622 + k6 * 20, -22, 15, 44, 4, f > 0.5 ? RED : 'rgba(255,93,108,0.14)', 'rgba(255,93,108,0.6)', 2);
    }
    c.restore();
  });
}

export function copies(c: C, t: number, A: A, tops: [number, number][]) {
  const faqAt = A.their! - 0.2, faq = t >= faqAt;
  const out = faq ? 1 - pr(t, faqAt, faqAt + 0.35, (x) => x) : 1;
  c.save(); c.globalAlpha *= out;
  U.scrim(c, 960, 150, 760, 140, 0.92);
  headline(c, 'Not a backup by itself.', 960, 172, 80, BLACK, BONE, t, A.copyAt!, { hi: 2 });
  // copies are identical: the same photo lands on top of all three stacks
  tops.forEach(([x, y], i) => {
    const k = ob((t - (A.keep! - 0.45 + i * 0.1)) / 0.35);
    if (k <= 0) return;
    c.save(); c.translate(x, y); c.scale(k, k); c.rotate(-0.03); print(c, K.dogsnow, 0, 0, 0, 264); c.restore();
  });
  // the third copy lives somewhere else: another roof over it
  const roof = pr(t, A.keep!, A.keep! + 0.45, ease.inOutCubic);
  const third = tops[2];
  if (roof > 0 && third) {
    const [x, y] = third;
    c.strokeStyle = AMBER; c.lineWidth = 8; c.lineJoin = 'round'; c.lineCap = 'round';
    c.setLineDash([1180 * roof, 1200]);
    c.beginPath(); c.moveTo(x - 172, y + 140); c.lineTo(x - 172, y - 88); c.lineTo(x, y - 190); c.lineTo(x + 172, y - 88); c.lineTo(x + 172, y + 140); c.closePath(); c.stroke();
    c.setLineDash([]);
  }
  ['copy 1', 'copy 2', 'copy 3: off-site'].forEach((s, i) => {
    chip(c, 470 + i * 490, 830, s, 40, { t, t0: A.keep! - 0.1 + i * 0.14, fill: 'rgba(36,30,66,0.95)', col: BONE, line: i === 2 ? AMBER : BLUE });
  });
  c.restore();
  if (!faq) return;
  const card = rise(t, faqAt);
  c.save(); c.translate(960, 510 + 40 * (1 - card.a)); c.scale(card.s, card.s); c.globalAlpha *= card.a;
  box(c, -680, -270, 1360, 540, 36, 'rgba(20,18,34,0.98)', 'rgba(157,153,187,0.5)', 3);
  // the words leave first; the card itself becomes the demo's address bar (outro)
  c.globalAlpha *= 1 - pr(t, A.outAt! - 0.22, A.outAt!, (x) => x);
  text(c, "IMMICH'S OWN FAQ", 0, -180, 36, MONOB, ASH, 'center', 6);
  text(c, '"Will Immich save me money?"', 0, -60, 72, BOLD, BONE, 'center');
  const a = ob((t - A.probably! + 0.05) / 0.35);
  if (a > 0) {
    c.save(); c.translate(0, 100); c.scale(lerp(1.5, 1, clamp((t - A.probably!) / 0.16)), lerp(1.5, 1, clamp((t - A.probably!) / 0.16)));
    text(c, 'Probably not.', 0, 30, 132, BLACK, AMBER, 'center');
    c.restore();
    const line = pr(t, A.probably! + 0.45, A.probably! + 0.85);
    if (line > 0) { c.fillStyle = AMBER; box(c, -340, 160, 680 * line, 12, 6, AMBER); }
  }
  text(c, 'docs.immich.app/FAQ', 0, 222, 36, MONO, ASH, 'center');
  c.restore();
}

// ---------------------------------------------------------------- demo and end (line 18)
export function outro(c: C, t: number, A: A) {
  U.scrim(c, 960, 360, 900, 340, 0.93 * pr(t, A.outAt!, A.outAt! + 0.4, (x) => x));
  // the FAQ card folds up into the address bar of the public demo
  const k = ease.outCubic(clamp((t - A.outAt!) / 0.45));
  const w = lerp(1360, 1120, k), h = lerp(540, 140, k), cy = lerp(510, 270, k);
  c.save(); c.translate(960, cy);
  box(c, -w / 2, -h / 2, w, h, lerp(36, 70, k), `rgb(${Math.round(lerp(20, 33, k))},${Math.round(lerp(18, 33, k))},${Math.round(lerp(34, 36, k))})`);
  c.lineWidth = lerp(3, 4, k);
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, lerp(36, 70, k));
  c.strokeStyle = `rgba(157,153,187,${0.5 * (1 - k)})`; c.stroke();
  c.save(); c.globalAlpha *= k; c.strokeStyle = APPBLUE; c.stroke(); c.restore();
  // loading while the address types itself, then a plain search glass
  if (t < A.try! + 0.7) {
    c.save(); c.globalAlpha *= clamp((k - 0.7) / 0.3); c.strokeStyle = APPBLUE; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.arc(-w / 2 + 80, 0, 24, Math.PI * 1.15 + t * 5, Math.PI * 0.85 + t * 5); c.stroke(); c.restore();
  } else U.magnifier(c, -w / 2 + 80, 0, 40, APPBLUE, 6);
  const url = 'demo.immich.app';
  const n = Math.floor(url.length * clamp((snapT(t) - A.try!) / 0.7) + 1e-6);
  text(c, url.slice(0, n), -w / 2 + 140, 24, 68, BOLD, BONE);
  c.restore();
  headline(c, 'try the public demo: link in the description', 960, 420, 44, BOLD, AMBER, t, A.links! - 0.1);
}
