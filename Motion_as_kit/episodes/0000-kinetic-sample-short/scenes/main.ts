// Kinetic style sample (theme `workbench`): LocalSend, 27 s. Not for upload. One card per spoken beat, each pushed off by the
// next; Nut (the hex-nut helper) does what the sentence says on the workbench; the bench types the name when the voice says it.
// Frame 0 and the last frame are the same picture, so it loops.
import type { Frame, PostOverrides } from '@engine/scene';
import { W, H } from '@engine/gl';
import { HEX, rgba } from '@engine/palette';
import { F } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { rr, star } from '@kit/_ui';
import * as K from '@kit/_kinetic';

const { CX, HERO_Y: CY, HERO_W: CW, HERO_H: CH, FLOOR: FL } = K.KIN;
const HEAVY = F.archivo(100, 900), BOLD = F.archivo(100, 700), MONO = F.mono(600);
const STARS = 105785; // github.com/localsend/localsend, 23 Dec 2026
type C = CanvasRenderingContext2D;
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export default class KineticSample extends Stage {
  private T: Record<string, number> = {};
  private caps: K.Phrase[] = [];
  private dur = 27.28;

  build() {
    const L = this.ctx.lyrics.lines;
    const at = (line: number, word: string) => {
      const w = L[line]!.words.find((x) => key(x.w) === key(word));
      if (!w) throw new Error(`no word '${word}' in line ${line}`);
      return w.start;
    };
    this.dur = this.ctx.audio.duration;
    // Each swap takes K.PUSH (0.36 s). It starts in the pause before a line, on a half frame (no frame averages two
    // pictures), and early enough to stay inside one whole second, so only that 1 s render part needs more blur samples.
    const inOnePart = (c: number) => (Math.floor((c % 1 > 0.62 ? Math.floor(c) + 0.6 : c) * 30) + 0.5) / 30;
    const cut = (i: number) => inOnePart(L[i]!.start - 0.14);
    Object.assign(this.T, {
      send: at(0, 'send'), laptop: at(0, 'laptop'), no: at(0, 'no'), internet: at(0, 'internet'),
      c1: cut(1), wifi: at(1, 'Wi-Fi'), one: at(1, 'one'), free: at(1, 'free'),
      c2: cut(2), ls: at(2, 'LocalSend'),
      c3: cut(3), phone: at(3, 'phone'), lap2: at(3, 'laptop'), find: at(3, 'find'), each: at(3, 'each'), net: at(3, 'network'),
      c4: cut(4), goes: at(4, 'goes'), across: at(4, 'across'), nocl: at(4, 'No'), cloud: at(4, 'cloud'),
      c5: cut(5), enc: at(5, 'encrypted'), https: at(5, 'HTTPS'),
      c6: cut(6), win: at(6, 'Windows'), mac: at(6, 'Mac'), linux: at(6, 'Linux'), android: at(6, 'Android'), iphone: at(6, 'iPhone'),
      c7: cut(7), open: at(7, 'open'), over: at(7, 'over'), stars: at(7, 'stars'),
      c9: cut(8), catch: at(8, 'catch'), devices: at(8, 'devices'), same: at(8, 'same'),
      c10: cut(9), what: at(9, 'what'), first: at(9, 'first'),
    });
    this.T.c8 = 19.0 + 0.5 / 30;
    this.T.loop = inOnePart(this.dur - 0.42);
    this.caps = K.phrases(L, ['internet', 'Wi-Fi', 'free', 'LocalSend', 'find', 'straight', 'cloud', 'HTTPS', 'Android', '100,000', 'catch', 'same', 'first'], this.dur);
    this.caps[this.caps.length - 1]!.end = this.T.loop! + 0.2; // gone before the loop: frame 0 has no caption
  }

  // ------------------------------------------------------------------------------------------ cards
  private stageCard(c: C, t: number, tIn: number, tOut: number, fill: string, draw: () => void) {
    const m = K.pushed(t, tIn, tOut);
    if (!m) return;
    K.at(c, CX, CY, m, () => {
      K.card(c, CW, CH, { fill });
      c.save(); c.beginPath(); c.roundRect(-CW / 2 + 2, -CH / 2 + 2, CW - 4, CH - 4, 38); c.clip();
      draw();
      c.restore();
    });
  }

  private laptopArt(c: C, x: number, y: number, w: number, screen?: () => void) {
    const h = w * 0.64;
    c.fillStyle = HEX.ink; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, 18); c.fill();
    c.strokeStyle = HEX.bone; c.lineWidth = 7; c.stroke();
    c.fillStyle = HEX.bone; c.beginPath(); c.moveTo(x - w * 0.62, y + h / 2 + 14); c.lineTo(x + w * 0.62, y + h / 2 + 14); c.lineTo(x + w * 0.54, y + h / 2 + 36); c.lineTo(x - w * 0.54, y + h / 2 + 36); c.closePath(); c.fill();
    screen?.();
  }

  private phoneArt(c: C, x: number, y: number, h: number, screen?: () => void) {
    const w = h * 0.52;
    c.fillStyle = HEX.ink; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, w * 0.18); c.fill();
    c.strokeStyle = HEX.bone; c.lineWidth = 7; c.stroke();
    c.fillStyle = HEX.bone; c.beginPath(); c.roundRect(x - w * 0.18, y - h / 2 + 16, w * 0.36, 12, 6); c.fill();
    screen?.();
  }

  private fileTile(c: C, x: number, y: number, s = 1, rot = 0) {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
    const w = 150, h = 176, f = 40;
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(-w / 2, -h / 2 + 10, w, h, 18); c.fill();
    c.fillStyle = HEX.bone; c.beginPath();
    c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2 - f, -h / 2); c.lineTo(w / 2, -h / 2 + f); c.lineTo(w / 2, h / 2); c.lineTo(-w / 2, h / 2); c.closePath(); c.fill();
    c.fillStyle = HEX.ash; c.beginPath(); c.moveTo(w / 2 - f, -h / 2); c.lineTo(w / 2 - f, -h / 2 + f); c.lineTo(w / 2, -h / 2 + f); c.closePath(); c.fill();
    c.fillStyle = HEX.signal; c.beginPath(); c.roundRect(-w / 2 + 24, -h / 2 + 34, 70, 56, 10); c.fill();
    c.fillStyle = HEX.ink; c.beginPath(); c.moveTo(-w / 2 + 34, -h / 2 + 80); c.lineTo(-w / 2 + 56, -h / 2 + 56); c.lineTo(-w / 2 + 70, -h / 2 + 70); c.lineTo(-w / 2 + 78, -h / 2 + 62); c.lineTo(-w / 2 + 86, -h / 2 + 80); c.closePath(); c.fill();
    K.label(c, 'photos.zip', 0, h / 2 - 30, 23, { fam: MONO, col: HEX.ink });
    c.restore();
  }

  private cloudArt(c: C, x: number, y: number, s: number, col: string) {
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = col; c.beginPath();
    c.arc(-60, 12, 44, 0, TAU); c.arc(0, -18, 62, 0, TAU); c.arc(66, 10, 48, 0, TAU); c.rect(-60, 12, 126, 46); c.fill();
    c.restore();
  }

  private bigX(c: C, x: number, y: number, r: number, k: number, col = HEX.blood) {
    if (k <= 0) return;
    c.save(); c.strokeStyle = col; c.lineWidth = 22; c.lineCap = 'round';
    const a = clamp(k * 2), b = clamp(k * 2 - 1);
    c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x - r + 2 * r * a, y - r + 2 * r * a); c.stroke();
    if (b > 0) { c.beginPath(); c.moveTo(x + r, y - r); c.lineTo(x + r - 2 * r * b, y - r + 2 * r * b); c.stroke(); }
    c.restore();
  }

  private dashed(c: C, pts: [number, number][], k: number, col: string, lw = 7, dash: number[] = [18, 18], off = 0) {
    if (k <= 0) return;
    const [p0, p1, p2] = pts as [[number, number], [number, number], [number, number]];
    c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.setLineDash(dash); c.lineDashOffset = -off;
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = (i / 40) * clamp(k), m = 1 - u;
      const x = m * m * p0[0] + 2 * m * u * p1[0] + u * u * p2[0], y = m * m * p0[1] + 2 * m * u * p1[1] + u * u * p2[1];
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.stroke(); c.restore();
  }

  private hook(c: C, t: number) {
    const T = this.T;
    this.laptopArt(c, 170, 110, 360, () => {
      K.label(c, 'your laptop', 170, 108, 34, { col: HEX.ash });
    });
    const gone = K.to(t, T.internet! + 0.45, T.internet! + 0.8);
    c.save(); c.translate(0, gone * 420); c.globalAlpha *= 1 - gone;
    K.popAt(c, t + 0.4, 0, -200, -170, () => {
      this.cloudArt(c, 0, 0, 1.15, t < T.no! ? '#5A6AA8' : HEX.graphite);
      K.label(c, 'internet', 0, 108, 36, { fam: HEAVY, col: HEX.ash });
    });
    this.bigX(c, -200, -160, 90, K.to(t, T.no!, T.no! + 0.22));
    c.restore();
    this.dashed(c, [[-330, 330], [-160, -40], [40, 60]], K.glide(t, T.send!, T.laptop! + 0.3), HEX.signal, 8, [16, 20], t * 60);
    K.burst(c, t, T.internet! + 0.14, 130, -220, HEX.blood, 22, 5, 0.8);
    K.stamp(c, t, T.internet!, 'NO INTERNET', 130, -220, { size: 60 });
  }

  private wifiArt(c: C, x: number, y: number, k: number, col: string, s = 1) {
    c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = 34;
    [70, 140, 210].forEach((r, i) => {
      const u = clamp(k * 3.4 - i * 0.9);
      if (u <= 0) return;
      c.beginPath(); c.arc(0, 0, r, -Math.PI / 2 - 0.78 * u, -Math.PI / 2 + 0.78 * u); c.stroke();
    });
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, 26 * clamp(k * 4), 0, TAU); c.fill();
    c.restore();
  }

  private wifi(c: C, t: number) {
    const T = this.T;
    this.wifiArt(c, -200, 130, K.to(t, T.c1! + 0.1, T.wifi! + 0.4), HEX.acid);
    K.popAt(c, t, T.wifi!, -200, 230, () => K.pill(c, 'your Wi-Fi', 0, 0, { size: 36, line: HEX.acid }));
    K.dropAt(c, t, T.one!, 210, 30, () => {
      c.setLineDash([22, 18]); c.strokeStyle = HEX.ash; c.lineWidth = 7; c.beginPath(); c.roundRect(-140, -140, 280, 280, 60); c.stroke(); c.setLineDash([]);
      K.label(c, '?', 0, 62, 180, { fam: HEAVY, col: HEX.ash });
    });
    K.burst(c, t, T.free! + 0.14, 230, -170, HEX.signal, 20, 9, 0.7);
    K.stamp(c, t, T.free!, 'FREE', 230, -170, { col: HEX.signal, size: 76, rot: 0.14 });
  }

  private appMark(c: C, x: number, y: number, s: number, col: string) {
    // our own two-arrow glyph (not the project's logo)
    c.save(); c.translate(x, y); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = s * 0.26; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const dir of [1, -1]) {
      const yy = -dir * s * 0.34;
      c.beginPath(); c.moveTo(-dir * s * 0.72, yy); c.lineTo(dir * s * 0.34, yy); c.stroke();
      c.beginPath(); c.moveTo(dir * s * 0.78, yy); c.lineTo(dir * s * 0.28, yy - s * 0.34); c.lineTo(dir * s * 0.28, yy + s * 0.34); c.closePath(); c.fill();
    }
    c.restore();
  }

  private nameCard(c: C, t: number) {
    const T = this.T;
    K.burst(c, t, T.ls!, 0, -110, HEX.ember, 34, 11, 1.2);
    K.popAt(c, t, T.ls! - 0.04, 0, -110, () => {
      c.fillStyle = HEX.signal; c.beginPath(); c.roundRect(-130, -130, 260, 260, 62); c.fill();
      this.appMark(c, 0, 0, 100, HEX.ink);
    }, 0.4);
    K.popAt(c, t, T.ls!, 0, 140, () => K.label(c, 'LocalSend', 0, 0, 124, { fam: HEAVY }), 0.34);
    K.popAt(c, t, T.ls! + 0.25, 0, 240, () => K.pill(c, 'open-source file sharing', 0, 0, { size: 36, line: HEX.ash }));
    K.popAt(c, t, T.c2! + 0.2, 0, -300, () => K.label(c, 'ILLUSTRATION', 0, 0, 24, { col: HEX.ash }));
  }

  private map(c: C, t: number) {
    const T = this.T;
    // the router
    K.popAt(c, t, T.c3! + 0.1, 0, -220, () => {
      c.fillStyle = HEX.ink; c.beginPath(); c.roundRect(-96, -10, 192, 70, 18); c.fill(); c.strokeStyle = HEX.bone; c.lineWidth = 6; c.stroke();
      for (const x of [-66, 66]) { c.beginPath(); c.moveTo(x, -10); c.lineTo(x * 1.3, -80); c.stroke(); }
      c.fillStyle = HEX.acid; for (const x of [-50, -20, 10]) { c.beginPath(); c.arc(x, 26, 8, 0, TAU); c.fill(); }
    });
    this.wifiArt(c, 0, -268, K.to(t, T.c3! + 0.2, T.phone!), rgba('acid', 0.55), 0.42);
    this.dashed(c, [[-230, 90], [-200, -170], [-100, -200]], K.to(t, T.find!, T.find! + 0.3), HEX.ash, 6, [14, 16], t * 40);
    this.dashed(c, [[230, 110], [200, -170], [100, -200]], K.to(t, T.find! + 0.12, T.find! + 0.42), HEX.ash, 6, [14, 16], t * 40);
    const link = K.to(t, T.each!, T.each! + 0.4);
    this.dashed(c, [[-175, 150], [0, 30], [140, 150]], link, HEX.acid, 12, [1000, 0]);
    K.popAt(c, t, T.phone!, -250, 150, () => this.phoneArt(c, 0, 0, 250));
    K.popAt(c, t, T.lap2!, 230, 150, () => this.laptopArt(c, 0, 0, 230));
    K.popAt(c, t, T.phone! + 0.1, -250, 320, () => K.label(c, 'your phone', 0, 0, 34, { col: HEX.ash }));
    K.popAt(c, t, T.lap2! + 0.1, 230, 310, () => K.label(c, 'your laptop', 0, 0, 34, { col: HEX.ash }));
    if (t > T.each! + 0.36) {
      for (let i = 0; i < 2; i++) {
        const u = ((t - T.each! - 0.36) * 1.6 + i * 0.5) % 1;
        c.fillStyle = rgba('acid', 1 - u); const m = 1 - u;
        c.beginPath(); c.arc(m * m * -175 + u * u * 140, m * m * 150 + 2 * m * u * 30 + u * u * 150, 14, 0, TAU); c.fill();
      }
    }
    K.popAt(c, t, T.net!, 0, 40, () => K.pill(c, 'same Wi-Fi', 0, 0, { size: 34, fill: HEX.ink, line: HEX.acid, col: HEX.acid }));
  }

  private flight(c: C, t: number) {
    const T = this.T;
    const land = T.across! + 0.42, go = T.goes! - 0.05;
    const u = ease.inOutCubic(clamp((t - go) / (land - go)));
    this.phoneArt(c, -250, 90, 420, () => { if (u <= 0) this.fileTile(c, -250, 90, 0.85); });
    this.laptopArt(c, 200, 110, 390, () => {
      if (u >= 1) {
        this.fileTile(c, 200, 96, 0.82);
        c.fillStyle = HEX.acid; c.beginPath(); c.arc(292, 30, 34, 0, TAU); c.fill();
        c.strokeStyle = HEX.ink; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(276, 30); c.lineTo(288, 43); c.lineTo(309, 17); c.stroke();
      }
    });
    const bz = (k: number): [number, number] => { const m = 1 - k; return [m * m * -250 + 2 * m * k * -20 + k * k * 200, m * m * 90 + 2 * m * k * -430 + k * k * 96]; };
    this.dashed(c, [[-250, 90], [-20, -430], [200, 96]], u, rgba('acid', 0.8), 9, [22, 22], t * 80);
    if (u > 0 && u < 1) {
      for (let i = 5; i >= 1; i--) { const k = Math.max(0, u - i * 0.035); const [x, y] = bz(k); c.fillStyle = rgba('signal', 0.12 * (6 - i) / 2); c.beginPath(); c.arc(x, y, 30 - i * 3, 0, TAU); c.fill(); }
      const [x, y] = bz(u);
      this.fileTile(c, x, y, 0.85, Math.sin(u * Math.PI) * 0.35 - 0.1);
    }
    K.burst(c, t, land, 200, 96, HEX.acid, 30, 17, 1.1);
    K.popAt(c, t, land + 0.08, 0, 338, () => K.pill(c, 'direct, over your network', 0, 0, { size: 34, fill: HEX.ink, line: HEX.acid }));
    K.dropAt(c, t, T.nocl!, -30, -262, () => {
      this.cloudArt(c, 0, 0, 0.95, HEX.graphite);
      K.label(c, 'cloud', 0, 94, 32, { fam: HEAVY, col: HEX.ash });
    }, 180);
    this.bigX(c, -30, -256, 62, K.to(t, T.cloud!, T.cloud! + 0.2));
  }

  private secure(c: C, t: number) {
    const T = this.T;
    // a tube between the two devices, the file travelling inside it
    c.fillStyle = rgba('acid', 0.1); c.strokeStyle = HEX.acid; c.lineWidth = 7;
    c.beginPath(); c.roundRect(-300, 40, 600, 150, 75); c.fill(); c.stroke();
    this.phoneArt(c, -330, 115, 230);
    this.laptopArt(c, 320, 100, 190);
    const u = ((t - T.c5!) * 0.55) % 1;
    this.fileTile(c, lerp(-200, 190, u), 115, 0.55);
    const snap = K.to(t, T.enc!, T.enc! + 0.2);
    K.dropAt(c, t, T.c5! + 0.15, 0, -130, () => {
      c.save(); c.translate(0, -36 * (1 - snap)); c.strokeStyle = HEX.bone; c.lineWidth = 30; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-70, 0); c.lineTo(-70, -50); c.arc(0, -50, 70, Math.PI, 0); c.lineTo(70, -10); c.stroke(); c.restore();
      c.fillStyle = HEX.signal; rr(c, -122, -12, 244, 188, 34); c.fill();
      c.fillStyle = HEX.ink; c.beginPath(); c.arc(0, 64, 24, 0, TAU); c.fill(); c.fillRect(-10, 70, 20, 50);
    });
    K.burst(c, t, T.enc! + 0.18, 0, -90, HEX.acid, 24, 23, 0.9);
    K.stamp(c, t, T.https!, 'HTTPS', 0, 270, { col: HEX.acid, size: 66, rot: -0.06 });
  }

  private deviceIcon(c: C, kind: number) {
    c.strokeStyle = HEX.bone; c.fillStyle = HEX.bone; c.lineWidth = 6; c.lineJoin = 'round'; c.lineCap = 'round';
    if (kind === 0) { rr(c, -44, -38, 88, 62, 8); c.stroke(); c.beginPath(); c.moveTo(0, 24); c.lineTo(0, 42); c.moveTo(-24, 44); c.lineTo(24, 44); c.stroke(); }
    else if (kind === 1) { rr(c, -40, -32, 80, 52, 8); c.stroke(); c.beginPath(); c.moveTo(-56, 36); c.lineTo(56, 36); c.stroke(); }
    else if (kind === 2) { rr(c, -46, -38, 92, 76, 10); c.stroke(); c.beginPath(); c.moveTo(-28, -16); c.lineTo(-8, 0); c.lineTo(-28, 16); c.moveTo(2, 18); c.lineTo(28, 18); c.stroke(); }
    else { rr(c, -27, -46, 54, 92, 12); c.stroke(); c.beginPath(); c.arc(0, 32, 4, 0, TAU); c.fill(); if (kind === 3) { c.beginPath(); c.moveTo(-10, -34); c.lineTo(10, -34); c.stroke(); } }
  }

  private devices(c: C, t: number) {
    const T = this.T;
    K.label(c, 'runs on', 0, -240, 56, { fam: HEAVY, col: HEX.ash });
    K.label(c, 'Not affiliated with Apple, Google or Microsoft', 0, -192, 24, { col: HEX.ash });
    const names = ['Windows', 'Mac', 'Linux', 'Android', 'iPhone'], when = [T.win!, T.mac!, T.linux!, T.android!, T.iphone!];
    names.forEach((n, i) => {
      K.popAt(c, t, when[i]!, -332 + i * 166, 30, () => {
        c.fillStyle = HEX.ink; rr(c, -75, -110, 150, 220, 26); c.fill(); c.strokeStyle = i === 3 && t > T.iphone! + 0.4 ? HEX.signal : HEX.graphite; c.lineWidth = 4; c.stroke();
        c.save(); c.translate(0, -26); this.deviceIcon(c, i); c.restore();
        K.label(c, n, 0, 76, 31, { fam: HEAVY });
      }, 0.3);
    });
    c.fillStyle = HEX.graphite; c.fillRect(-420, 150, 840, 10);
  }

  private ring(c: C, x: number, y: number, rx: number, ry: number, k: number, col = HEX.signal) {
    if (k <= 0) return;
    c.save(); c.strokeStyle = col; c.lineWidth = 8; c.lineCap = 'round';
    c.beginPath(); c.ellipse(x, y, rx, ry, -0.05, -2.4, -2.4 + clamp(k) * (TAU + 0.25)); c.stroke(); c.restore();
  }

  private repo(c: C, t: number) {
    const T = this.T;
    c.fillStyle = HEX.ink; rr(c, -400, -320, 800, 84, 42); c.fill();
    K.label(c, 'github.com/localsend/localsend', -360, -266, 34, { fam: MONO, align: 'left', col: HEX.ash });
    K.label(c, 'localsend / localsend', -380, -150, 60, { fam: HEAVY, align: 'left' });
    K.label(c, 'Share files with nearby devices', -380, -84, 38, { align: 'left', col: HEX.ash });
    K.label(c, 'no internet needed', -380, -34, 38, { align: 'left', col: HEX.ash });
    ['app', 'lib', 'server', 'README.md', 'LICENSE'].forEach((f, i) => {
      const y = 40 + i * 58;
      K.popAt(c, t, T.c7! + 0.25 + i * 0.07, -380, y, () => {
        c.fillStyle = HEX.graphite; rr(c, 0, -22, 32, 26, 5); c.fill();
        K.label(c, f, 52, 2, 32, { fam: MONO, align: 'left', col: HEX.bone });
      });
    });
    K.popAt(c, t, T.open! - 0.1, 210, 110, () => K.pill(c, 'Apache-2.0', 0, 0, { size: 44, line: HEX.acid, col: HEX.acid }));
    this.ring(c, 210, 110, 190, 74, K.to(t, T.open!, T.open! + 0.4), HEX.signal);
    K.label(c, 'ILLUSTRATION', 380, 330, 22, { align: 'right', col: HEX.ash });
  }

  private starCard(c: C, t: number) {
    const T = this.T;
    // the burst stays above the number, so no spark runs through a digit or a letter
    c.save(); c.beginPath(); c.rect(-440, -360, 880, 355); c.clip();
    K.burst(c, t, T.stars! + 0.2, 0, -170, HEX.ember, 30, 29, 1.2);
    c.restore();
    K.popAt(c, t, T.c8! + 0.06, 0, -170, () => star(c, 0, 0, 130, HEX.signal), 0.4);
    const n = K.roll(t, T.over! - 0.04, T.stars! + 0.2, STARS);
    K.label(c, n.toLocaleString('en-US'), 0, 110, 148, { fam: HEAVY });
    K.label(c, 'GitHub stars', 0, 190, 48, { fam: BOLD, col: HEX.ember });
    K.label(c, 'as of 23 December 2026', 0, 244, 30, { col: HEX.ash });
    this.ring(c, 0, 64, 370, 80, K.to(t, T.stars! + 0.15, T.stars! + 0.5));
  }

  private catchCard(c: C, t: number) {
    const T = this.T;
    K.stamp(c, t, T.catch!, 'THE CATCH', 0, -260, { col: HEX.signal, size: 70, rot: -0.05 });
    const join = ease.outBack(clamp((t - T.same!) / 0.4), 1.2);
    c.strokeStyle = HEX.acid; c.lineWidth = 7; c.setLineDash([20, 18]); c.lineDashOffset = -t * 30;
    c.beginPath(); c.arc(-150, 90, 270, 0, TAU); c.stroke(); c.setLineDash([]);
    this.wifiArt(c, -150, -50, K.to(t, T.c9!, T.catch!), rgba('acid', 0.8), 0.45);
    K.popAt(c, t, T.c9! + 0.1, -240, 130, () => this.phoneArt(c, 0, 0, 220));
    const lx = lerp(270, -40, join);
    K.popAt(c, t, T.c9! + 0.2, lx, 130, () => this.laptopArt(c, 0, 0, 200));
    const ok = t >= T.same! + 0.25;
    if (!ok && t > T.devices!) {
      this.dashed(c, [[-170, 130], [0, 130], [30, 130]], 1, HEX.blood, 10);
      this.bigX(c, 80, 130, 34, K.to(t, T.devices!, T.devices! + 0.2));
    } else if (ok) this.dashed(c, [[-175, 130], [-160, 130], [-130, 130]], 1, HEX.acid, 12, [1000, 0]);
    K.burst(c, t, T.same! + 0.28, -140, 130, HEX.acid, 22, 31, 0.8);
    K.popAt(c, t, T.same!, 40, 320, () => K.pill(c, 'same network only', 0, 0, { size: 38, fill: HEX.ink, line: HEX.signal }));
  }

  private cta(c: C, t: number) {
    const T = this.T;
    K.popAt(c, t, T.c10! + 0.1, 0, -150, () => K.label(c, '?', 0, 90, 280, { fam: HEAVY, col: HEX.signal }), 0.4);
    ['a photo', 'a video', 'a PDF'].forEach((s, i) => K.dropAt(c, t, T.what! + i * 0.2, (i - 1) * 250, 90, () => K.pill(c, s, 0, 0, { size: 40, fill: HEX.ink, line: HEX.ash }), 300));
  }

  // ------------------------------------------------------------------------------------------ the helper
  private actor(t: number): K.NutPose & { holding: boolean } {
    const T = this.T;
    const hops: [number, number, number, number, number][] = [
      [T.c1! + 0.04, T.c1! + 0.44, 235, 760, 230],
      [T.ls! - 0.12, T.ls! + 0.24, 760, 500, 170],
      [T.c3! + 0.06, T.c3! + 0.46, 500, 150, 150],
      [T.goes! - 0.05, T.across! + 0.42, 150, 790, 190],
      [T.c6! + 0.02, T.c6! + 0.3, 790, 168, 160],
      [T.mac! - 0.2, T.mac! + 0.02, 168, 334, 80],
      [T.linux! - 0.14, T.linux! + 0.05, 334, 500, 80],
      [T.android! - 0.2, T.android! + 0.02, 500, 666, 80],
      [T.iphone! - 0.2, T.iphone! + 0.02, 666, 832, 80],
      [T.c9! + 0.02, T.c9! + 0.42, 832, 165, 220],
      [T.c10! + 0.02, T.c10! + 0.42, 165, 500, 180],
      [T.loop!, T.loop! + 0.18, 500, 235, 110],
    ];
    let p: Partial<K.NutPose> = { x: 235, y: FL, ...K.bounce(t) };
    for (const [t0, t1, a, b, h] of hops) {
      if (t < t0 - 0.1) break;
      p = K.hop(t, t0, t1, [a, FL], [b, FL], h);
      if (t > t1 + 0.22) p = { x: b, y: FL, ...K.bounce(t) };
    }
    let armL = -0.6, armR = -0.6, mood: K.Mood = 'idle', look: [number, number] = [0.6, -0.6], holding = false, tilt = p.tilt ?? 0;
    if (t < T.c1!) { holding = true; armL = armR = 1.3; look = [1, -0.5]; if (t > T.no!) mood = 'wow'; }
    else if (t < T.c2!) { armL = 1.0; look = [-0.9, -0.8]; if (t > T.free!) mood = 'happy'; }
    else if (t < T.c3!) { if (t > T.ls!) { armL = armR = 1.2 + 0.12 * Math.sin(t * 16); mood = 'happy'; } else look = [0, -1]; }
    else if (t < T.c4!) { armR = t > T.find! ? 0.9 : -0.5; look = [0.9, -0.8]; }
    else if (t < T.c5!) { armL = armR = t < T.across! + 0.42 && t > T.goes! ? 0.5 : -0.6; mood = t > T.across! + 0.42 ? 'happy' : 'idle';
      if (t > T.nocl!) { mood = 'serious'; tilt += 0.12 * Math.sin((t - T.nocl!) * 22) * Math.exp(-(t - T.nocl!) * 3); } }
    else if (t < T.c6!) { armL = 0.9; look = [-0.9, -0.9]; mood = t > T.enc! + 0.2 ? 'happy' : 'idle'; }
    else if (t < T.c7!) { armL = armR = 0.6; mood = 'happy'; }
    else if (t < T.c9!) { armL = 1.05; look = [-0.9, -0.9]; mood = t > T.stars! ? 'happy' : t > T.over! ? 'wow' : 'idle'; }
    else if (t < T.c10!) { mood = t > T.same! + 0.3 ? 'happy' : 'serious'; armL = armR = -0.9; look = [0.8, -0.8]; }
    else { holding = t > T.loop! - 0.06; armL = armR = holding ? 1.3 : 0.9; mood = t < T.loop! ? 'happy' : 'idle'; look = t < T.loop! ? [0, 0] : [1, -0.5]; }
    return { ...(p as K.NutPose), armL, armR, mood, look, tilt, holding, s: 1.05 };
  }

  // ------------------------------------------------------------------------------------------ frame
  override draw(c: C, f: Frame) {
    const t = f.t, T = this.T;
    K.backdrop(c, t, W, H);
    this.stageCard(c, t, 0, T.c1!, '#1F2744', () => this.hook(c, t));
    this.stageCard(c, t, T.c1!, T.c2!, '#232C4F', () => this.wifi(c, t));
    this.stageCard(c, t, T.c2!, T.c3!, '#2B2B4A', () => this.nameCard(c, t));
    this.stageCard(c, t, T.c3!, T.c4!, '#1B2A4A', () => this.map(c, t));
    this.stageCard(c, t, T.c4!, T.c5!, '#222A48', () => this.flight(c, t));
    this.stageCard(c, t, T.c5!, T.c6!, '#163540', () => this.secure(c, t));
    this.stageCard(c, t, T.c6!, T.c7!, '#27304F', () => this.devices(c, t));
    this.stageCard(c, t, T.c7!, T.c8!, '#171E36', () => this.repo(c, t));
    this.stageCard(c, t, T.c8!, T.c9!, '#22294A', () => this.starCard(c, t));
    this.stageCard(c, t, T.c9!, T.c10!, '#3B2717', () => this.catchCard(c, t));
    this.stageCard(c, t, T.c10!, T.loop!, '#232C4F', () => this.cta(c, t));
    this.stageCard(c, t, T.loop!, 999, '#1F2744', () => this.hook(c, 0));
    K.bench(c, t, { teaser: 'a free app', name: 'LocalSend', licence: 'Apache-2.0', reveal: T.ls!, reset: T.loop!, mark: (cc, x, y, s) => this.appMark(cc, x, y, s, HEX.ink) });
    const a = this.actor(t);
    K.nut(c, t, a);
    if (a.holding) this.fileTile(c, a.x, a.y - 64 - 164 * (a.sy ?? 1), 0.82 * (t < T.c1! ? 1 : K.pop(t, T.loop! - 0.06, 0.2)), Math.sin(t * 3.1) * 0.05);
    subscribe(c, t, T.first! - 0.25, T.loop! - 0.04, { x: CX - 6, y: 1096, s: 0.9 });
    K.drawPhrases(c, t, this.caps);
  }

  override post(_f: Frame): PostOverrides {
    return { bloom: 0.22, vignette: 0.22, grain: 0.028, ca: 0, halation: 0.08 };
  }
}
