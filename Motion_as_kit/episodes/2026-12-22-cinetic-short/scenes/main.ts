// The Cinetic Short (theme `museum`): a gallery wall at night. The framed print is Cinetic's Jump example, redrawn: one
// word of code on the museum placard repaints it (Cobalt -> Coral -> Lagoon). Then the name, the README's brief, the four
// helps the project says it gives, the GitHub page, the catch and the question; a splash of cobalt closes the loop.
// Everything recreated is tagged on screen; every beat is anchored to a spoken word (tl.ts).
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { clamp, ease, lerp, pulse, TAU, noise2 } from '@engine/util';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { makeTimes, type Times } from '@ep/tl';
import { Gallery, PAINT, type Cam, type State, type Head } from '@ep/gallery';
import { makeArt, drawName, drawInstall, drawBrief, drawStudies, drawProof, drawCatch, tagPill, badge, CX, type Art } from '@ep/cards';
import { makeCaps, drawCaptions, type Cap } from '@ep/caps';
import type { InkName } from '@ep/ink';
import { INK, COBALT, RED, LAGOON, type C } from '@ep/look';

const W = 1080, H = 1920;
const FLOOD = 0.52; // seconds an ink splash takes to open the next room
const pr = (t: number, a: number, b: number, f: (x: number) => number = ease.inOutCubic) => f(clamp((t - a) / (b - a)));
const out = ease.outCubic;
/** half the peak speed of inOutCubic, so fast moves blur into a smear instead of stepped copies */
const sine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);
const HOME: Cam = { tx: 0, ty: 0, zoom: 1, yaw: 0, pitch: 0 };
const PLAC: Cam = { tx: -12, ty: -170, zoom: 1.12, yaw: 0.07, pitch: -0.025 };
const mixCam = (a: Cam, b: Cam, k: number): Cam => ({ tx: lerp(a.tx, b.tx, k), ty: lerp(a.ty, b.ty, k), zoom: lerp(a.zoom, b.zoom, k), yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k) });
const col = new THREE.Color(), col2 = new THREE.Color();
const mixHex = (a: string, b: string, k: number) => `#${col.set(a).lerp(col2.set(b), clamp(k)).getHexString()}`;

/** a splash outline added to the current path (no beginPath); `spikes` adds thin thrown fingers */
function blobSub(c: C, cx: number, cy: number, r: number, seed: number, rot = 0, spikes = 0) {
  const n = 420;
  for (let i = 0; i <= n; i++) {
    const th = (i / n) * TAU;
    let k = 1 + 0.07 * noise2(Math.cos(th) * 3.1, Math.sin(th) * 3.1, seed) + 0.035 * noise2(Math.cos(th) * 9, Math.sin(th) * 9, seed + 1);
    k += 0.24 * Math.pow(Math.max(0, noise2(Math.cos(th) * 6.1, Math.sin(th) * 6.1, seed + 2)), 2);
    if (spikes) k += spikes * Math.pow(Math.max(0, noise2(Math.cos(th) * 16, Math.sin(th) * 16, seed + 3)), 3);
    const x = cx + Math.cos(th + rot) * r * k, y = cy + Math.sin(th + rot) * r * k;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.closePath();
}
const reach = (x: number, y: number) => Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y)) / 0.9;

/** the ink rim of a flood: a wet front, a thin second tide line with thrown fingers, and spatter ahead of it */
function rim(c: C, x: number, y: number, r: number, seed: number, color: string, u: number) {
  if (u <= 0 || u >= 1) return;
  c.save();
  c.strokeStyle = color; c.fillStyle = color; c.lineJoin = 'round';
  c.lineWidth = 34 * (1 - u) + 8; c.beginPath(); blobSub(c, x, y, r, seed); c.stroke();
  c.globalAlpha = 0.7; c.lineWidth = 9 * (1 - u) + 3; c.beginPath(); blobSub(c, x, y, r * 1.05, seed + 5, 0.035, 0.32); c.stroke(); c.globalAlpha = 1;
  for (let i = 0; i < 90; i++) {
    const big = i % 4 === 0, th = (i / 90) * TAU + seed + 0.3 * noise2(i * 2.3, 1, seed);
    const d = r * (1.08 + (big ? 0.3 : 0.48) * Math.abs(noise2(i * 0.7, 0.3, seed)));
    const s = (big ? 6 + 16 * Math.abs(noise2(i * 1.9, 4, seed)) : 2 + 5 * Math.abs(noise2(i * 3.1, 2, seed))) * (1 - u * 0.6);
    c.beginPath(); c.arc(x + Math.cos(th) * d, y + Math.sin(th) * d, s, 0, TAU); c.fill();
  }
  c.restore();
}

export default class CineticShort extends Stage {
  tm!: Times;
  gal!: Gallery;
  art!: Art;
  caps!: Cap[];

  build() {
    this.tm = makeTimes(this.ctx.lyrics.lines, this.ctx.end);
    this.gal = new Gallery(this.ctx.end);
    this.art = makeArt(this.gal.splash);
    this.caps = makeCaps(this.ctx.lyrics.lines, this.ctx.end);
  }

  override bg(_f: Frame, target: THREE.WebGLRenderTarget) {
    const r = this.ctx.renderer;
    r.setRenderTarget(target); r.setClearColor(new THREE.Color(INK), 1); r.clear();
  }

  private roomVisible(t: number) { const T = this.tm.T; return t < T.flood1 + FLOOD || t >= T.flood4; }
  /** true once the closing flood hides the frame and the room shows the opening again */
  private looping(t: number) { return t >= this.tm.T.endSwap; }

  // ------------------------------------------------------------------ the painting room
  private camAt(t: number): Cam {
    const T = this.tm.T;
    if (this.looping(t)) return HOME;
    if (t >= T.flood4) {
      const a = { ...HOME, zoom: 0.965, yaw: -0.06 };
      const b = { ...HOME, zoom: 1.03, yaw: 0.05 };
      return mixCam(a, b, pr(t, T.flood4, T.endSwap, ease.inOutQuad));
    }
    let cam = mixCam(HOME, { ...HOME, zoom: 1.08, yaw: -0.05 }, pr(t, 0, T.dive1, ease.outQuad));
    cam = mixCam(cam, PLAC, pr(t, T.dive1, T.dive1 + 0.42, sine));
    const wide1: Cam = { tx: 0, ty: 0, zoom: 1.0, yaw: -0.07, pitch: 0.012 };
    cam = mixCam(cam, wide1, pr(t, T.pull1, T.pull1 + 0.36, sine));
    cam = mixCam(cam, { ...PLAC, yaw: -0.06 }, pr(t, T.dive2, T.dive2 + 0.42, sine));
    cam = mixCam(cam, { ...wide1, yaw: 0.06 }, pr(t, T.pull2, T.pull2 + 0.36, sine));
    cam = mixCam(cam, { tx: 0, ty: 10, zoom: 0.94, yaw: 0.2, pitch: 0.035 }, pr(t, T.orbit, T.flood1 + 0.5, ease.inOutQuad));
    // a small punch on each repaint
    const punch = 0.045 * (pulse(t, T.wave1 + 0.05, 0.16) * clamp((t - T.wave1) * 20) + pulse(t, T.wave2 + 0.05, 0.16) * clamp((t - T.wave2) * 20));
    return { ...cam, zoom: cam.zoom * (1 + punch) };
  }

  private code(t: number): State['code'] {
    const T = this.tm.T;
    const blink = (from: number) => Math.floor((t - from) * 3.4) % 2 === 0;
    if (this.looping(t)) return { value: 'Cobalt', col: COBALT, sel: 0, caret: false };
    if (t >= T.flood4) return { value: '', col: COBALT, sel: 0, caret: Math.floor(t * 2.6) % 2 === 0 };
    const edit = (old: string, oc: string, neu: string, nc: string, sel: number, del: number, typ: number, typb: number) => {
      if (t < sel) return { value: old, col: oc, sel: 0, caret: false };
      if (t < del) return { value: old, col: oc, sel: pr(t, sel, sel + 0.12, out), caret: true };
      if (t < typ) return { value: old.slice(0, Math.max(0, Math.floor(old.length * (1 - (t - del) / (typ - del))))), col: oc, sel: 0, caret: true };
      const n = Math.ceil(neu.length * clamp((t - typ) / (typb - typ)));
      return { value: neu.slice(0, n), col: nc, sel: 0, caret: t < typb + 0.3 ? true : false };
    };
    if (t < T.sel2) return edit('Cobalt', COBALT, 'Coral', RED, T.sel1, T.del1, T.typ1, T.typ1b);
    const e = edit('Coral', RED, 'Lagoon', LAGOON, T.sel2, T.del2, T.typ2, T.typ2b);
    return t > T.typ2b + 0.3 && t < T.flood1 ? { ...e, caret: blink(T.typ2b) && t < T.typ2b + 0.9 } : e;
  }

  private head(t: number): State['head'] {
    const T = this.tm.T;
    // hidden until the question starts: a sequential render can otherwise show the last headline's texture for a moment
    if (t >= T.flood4 && !this.looping(t)) return { key: 'ask', typed: 0, p: pr(t, T.ask, T.ask + 0.75, ease.linear), a: t < T.ask ? 0 : 1 };
    const hook = (tt: number) => ({ key: 'hook' as Head, typed: Math.round(8 * clamp((tt - T.type0) / (T.type1 - T.type0))), p: 1 });
    if (this.looping(t)) return hook(t - this.tm.E);
    // the headline leaves as the camera pushes in on the placard, so it never slides under the tag, and it stays away until
    // the next card drops (no old word flashing back while the camera pulls out)
    const a = t >= T.wave2 ? 1 : t >= T.dive2 ? 1 - pr(t, T.dive2, T.dive2 + 0.2) : t >= T.wave1 ? 1 : 1 - pr(t, T.dive1, T.dive1 + 0.2);
    if (t < T.dive1 + 0.42) return { ...hook(t), a };
    // (the COBALT card would drop under the tag while the camera pulls back, and CORAL replaces it 0.4 s later: hidden)
    if (t < T.wave1) return { key: 'cobalt', typed: 0, p: pr(t, T.pull1 + 0.02, T.pull1 + 0.4, ease.linear), a: 0 };
    if (t < T.wave2) return { key: 'coral', typed: 0, p: pr(t, T.wave1, T.wave1 + 0.36, ease.linear), a };
    return { key: 'lagoon', typed: 0, p: pr(t, T.wave2, T.wave2 + 0.36, ease.linear), a };
  }

  private state(t: number): State {
    const T = this.tm.T, E = this.tm.E;
    const loop = this.looping(t), tt = loop ? t - E : t;
    const cta = !loop && t >= T.flood4;
    const waves = (w: number) => 0.78 * ease.inOutCubic(clamp((t - w) / 0.6));
    let a: InkName = 'cobalt', b: InkName = 'cobalt', wave = 0;
    if (!loop && !cta) {
      if (t >= T.wave2) { a = t >= T.wave2 + 0.6 ? 'lagoon' : 'coral'; b = 'lagoon'; wave = t >= T.wave2 + 0.6 ? 0 : waves(T.wave2); }
      else if (t >= T.wave1) { a = t >= T.wave1 + 0.6 ? 'coral' : 'cobalt'; b = 'coral'; wave = t >= T.wave1 + 0.6 ? 0 : waves(T.wave1); }
    }
    // the splash that closes the loop lands just before the last frame
    const prog = cta ? 0 : loop ? 1.16 * ease.outCubic(clamp((tt + 0.72) / 0.44)) : 1.16;
    const jumpA = cta ? 0 : loop ? pr(tt, -0.55, -0.32, out) : 1;
    // the word squashes when an ink lands on it (and when the loop's splash does)
    const squash = (w: number, x = t) => (x > w && x < w + 0.3 ? 0.15 * Math.sin((Math.PI * (x - w)) / 0.3) : 0);
    const s = 1 - (loop ? squash(-0.4, tt) : cta ? 0 : squash(T.wave1) + squash(T.wave2));
    const asc: [number, number] = !loop && t >= T.ascii0 && t < T.ascii1 + 0.05
      ? [pr(t, T.ascii1 - 0.2, T.ascii1 + 0.04, ease.inOutQuad), pr(t, T.ascii0, T.ascii0 + 0.24, ease.inOutQuad)]
      : [0, 0];
    // light: the lamp takes the colour of the print, the wall flashes with every repaint
    const breathe = 0.006 * Math.sin((TAU * 3 * t) / E);
    let pool = '#FFD2A0', washC = '#2F5BFF', washA = 0;
    if (!loop && !cta) {
      if (t >= T.wave1) { pool = mixHex('#FFD2A0', '#FF8266', (t - T.wave1) / 0.4); washC = '#FF3A2A'; washA = 0.005 + 0.066 * pulse(t, T.wave1 + 0.12, 0.3) * clamp((t - T.wave1) / 0.12); }
      if (t >= T.wave2) { pool = mixHex('#FF8266', '#69EFD0', (t - T.wave2) / 0.4); washC = '#10C7A3'; washA = 0.005 + 0.06 * pulse(t, T.wave2 + 0.12, 0.3) * clamp((t - T.wave2) / 0.12); }
    }
    if (cta) { pool = '#FFDCAE'; }
    const drops: State['drops'] = [];
    if (loop) drops.push({ which: 0, age: tt + this.tm.hookAge, a: 1 });
    else if (!cta) {
      drops.push({ which: 0, age: t + this.tm.hookAge, a: 1 - pr(t, T.wave1 - 0.05, T.wave1 + 0.25) });
      drops.push({ which: 1, age: t - T.wave1 - 0.06, a: 1 - pr(t, T.wave2 - 0.1, T.wave2 + 0.2) });
      drops.push({ which: 2, age: t - T.wave2 - 0.06, a: 1 });
      drops.push({ which: 3, age: t - T.burst, a: 1 });
    }
    return {
      t: loop ? tt : t,
      cam: this.camAt(t),
      ink: { a, b, wave, prog },
      jump: { a: jumpA, s, rot: cta ? 0 : -0.035 },
      ascii: asc,
      pool: { col: pool, a: 0.075 + breathe + (cta ? 0.012 : 0) },
      wash: { col: washC, a: washA },
      head: this.head(t),
      code: this.code(t),
      hint: { a: cta ? pr(t, T.flood4 + 0.3, T.flood4 + 0.7, out) : 0, caret: Math.floor(t * 2.6) % 2 === 0 },
      drops,
    };
  }

  override mid(f: Frame, target: THREE.WebGLRenderTarget) {
    if (!this.roomVisible(f.t)) return;
    this.gal.update(this.state(f.t));
    this.render3d(this.gal.scene, this.gal.camera, target);
  }

  // ------------------------------------------------------------------ 2D: rooms, floods, slides
  private room2d(c: C, name: 'name' | 'brief' | 'studies' | 'proof' | 'catch', t: number) {
    const T = this.tm.T;
    if (name === 'name') {
      // the wall starts centred and lifts when the install panel comes up
      const lift = pr(t, T.agentCard, T.agentCard + 0.45, sine) * 270 - 150;
      this.push(c, t, T.flood1, T.slide1, () => { drawName(c, this.art, T, t, lift); drawInstall(c, this.art, T, t); });
      tagPill(c, 'ILLUSTRATION · the Jump ink, redrawn', 48, 150);
    } else if (name === 'brief') {
      this.push(c, t, T.slide1, T.slide2, () => drawBrief(c, this.art, T, t));
      tagPill(c, 'OUR CARD · QUOTING THE README', 48, 150);
    } else if (name === 'studies') {
      this.push(c, t, T.slide2, T.flood2, () => drawStudies(c, this.art, T, t));
      tagPill(c, 'ILLUSTRATION · our sketch', 48, 150);
      badge(c, 1292, pr(t, T.slide2 + 0.3, T.slide2 + 0.6, out));
    } else if (name === 'proof') {
      this.push(c, t, T.flood2, T.flood3, () => drawProof(c, this.art, T, t));
      tagPill(c, 'ILLUSTRATION · GitHub page, redrawn', 48, 150);
    } else {
      this.push(c, t, T.flood3, T.flood4, () => drawCatch(c, this.art, T, t));
      tagPill(c, 'ILLUSTRATION · our summary of the README', 48, 150);
      badge(c, 1262, 1);
    }
  }

  /** a slow push toward the exhibit while its room is on screen */
  private push(c: C, t: number, a: number, b: number, draw: () => void) {
    const s = 1 + 0.04 * clamp((t - a) / (b - a + FLOOD));
    c.save(); c.translate(CX, 760); c.scale(s, s); c.translate(-CX, -760); draw(); c.restore();
  }

  private roomTag(c: C) { tagPill(c, 'ILLUSTRATION · redrawn Jump demo', 48, 132); }

  /** the new picture grows inside an ink splash */
  private floodIn(c: C, t: number, t0: number, x: number, y: number, seed: number, color: string, draw: () => void) {
    const u = clamp((t - t0) / FLOOD);
    const r = reach(x, y) * ease.inOutQuad(u);
    c.save();
    c.beginPath(); blobSub(c, x, y, r + 0.01, seed); c.clip();
    draw();
    c.restore();
    rim(c, x, y, r, seed, color, u);
  }

  override draw(c: C, f: Frame) {
    const t = f.t, T = this.tm.T;
    if (t < T.flood1) this.roomTag(c);
    else if (t < T.flood1 + FLOOD) { this.roomTag(c); this.floodIn(c, t, T.flood1, PAINT.px, PAINT.py, 11, '#0C8E79', () => this.room2d(c, 'name', t)); }
    else if (t < T.slide1) this.room2d(c, 'name', t);
    else if (t < T.slide2) this.room2d(c, 'brief', t); // hard cuts: the brief card drop and the tile pops animate the entrance
    else if (t < T.flood2) this.room2d(c, 'studies', t);
    else if (t < T.flood3) {
      if (t < T.flood2 + FLOOD) { this.room2d(c, 'studies', t); this.floodIn(c, t, T.flood2, 482, 780, 23, COBALT, () => this.room2d(c, 'proof', t)); }
      else this.room2d(c, 'proof', t);
    } else if (t < T.flood4) {
      if (t < T.flood3 + FLOOD) { this.room2d(c, 'proof', t); this.floodIn(c, t, T.flood3, 482, 560, 37, '#E8412F', () => this.room2d(c, 'catch', t)); }
      else this.room2d(c, 'catch', t);
    } else {
      this.roomTag(c);
      if (t < T.flood4 + FLOOD) {
        // the catch wall is torn open by a splash that shows the gallery again
        const u = clamp((t - T.flood4) / FLOOD), r = reach(PAINT.px, PAINT.py) * ease.inOutQuad(u);
        c.save(); c.beginPath(); c.rect(0, 0, W, H); blobSub(c, PAINT.px, PAINT.py, r + 0.01, 51); c.clip('evenodd');
        this.room2d(c, 'catch', t);
        c.restore();
        rim(c, PAINT.px, PAINT.py, r, 51, '#1546D8', u);
      }
    }
    // the channel's card, after the question
    if (t >= T.sub0 && t < T.sub1 + 0.4) subscribe(c, T.sub0 + (t - T.sub0) * 1.3, T.sub0, T.sub0 + (T.sub1 - T.sub0) * 1.3, { x: 482, y: 1416, s: 0.78, dark: true });
    this.closingSplash(c, t);
  }

  /** cobalt bursts out of the canvas, then falls back into it as the opening's splash (the loop) */
  private closingSplash(c: C, t: number) {
    const T = this.tm.T;
    if (t < T.endFlood || t >= T.endFlood1) return;
    const R = reach(PAINT.px, PAINT.py);
    const r = t < T.endSwap ? R * ease.inQuad(clamp((t - T.endFlood) / (T.endSwap - T.endFlood))) : R * (1 - ease.outQuad(clamp((t - T.endSwap) / (T.endFlood1 - T.endSwap))));
    if (r < 2) return;
    const g = c.createRadialGradient(PAINT.px, PAINT.py, 20, PAINT.px, PAINT.py, Math.max(40, r));
    g.addColorStop(0, '#1D6BFF'); g.addColorStop(0.55, '#0A31C2'); g.addColorStop(1, '#06135A');
    c.save(); c.fillStyle = g; c.beginPath(); blobSub(c, PAINT.px, PAINT.py, r, 71, 0, 0.55); c.fill();
    // wet streaks inside, so the flood reads as paint and not as a flat card
    c.save(); c.clip();
    for (let i = 0; i < 70; i++) {
      const th = (i / 70) * TAU + noise2(i, 3, 5) * 0.2, r0 = r * (0.18 + 0.3 * Math.abs(noise2(i * 1.3, 1, 9))), r1 = r * (0.85 + 0.35 * Math.abs(noise2(i * 0.7, 2, 9)));
      c.strokeStyle = i % 3 ? 'rgba(120,190,255,0.20)' : 'rgba(2,8,48,0.34)'; c.lineCap = 'round';
      c.lineWidth = 6 + 26 * Math.abs(noise2(i * 2.1, 4, 9));
      c.beginPath(); c.moveTo(PAINT.px + Math.cos(th) * r0, PAINT.py + Math.sin(th) * r0); c.lineTo(PAINT.px + Math.cos(th + 0.05) * r1, PAINT.py + Math.sin(th + 0.05) * r1); c.stroke();
    }
    c.restore();
    c.fillStyle = '#FF7A1F';
    for (let i = 0; i < 22; i++) {
      const th = (i / 22) * TAU + 0.4 + 0.5 * noise2(i * 3.1, 5, 3), d = r * (1.14 + 0.4 * Math.abs(noise2(i, 1, 3)));
      c.beginPath(); c.arc(PAINT.px + Math.cos(th) * d, PAINT.py + Math.sin(th) * d, 4 + 20 * Math.pow(Math.abs(noise2(i * 2, 2, 3)), 1.5), 0, TAU); c.fill();
    }
    c.restore();
  }

  override top(c: C, f: Frame) {
    drawCaptions(c, this.caps, f.t);
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, T = this.tm.T;
    const punch = 0.02 * (t > T.stamp ? pulse(t, T.stamp, 0.08) : 0) + 0.016 * (t > T.name ? pulse(t, T.name, 0.09) : 0);
    return { bloom: 0, halation: 0, ca: 0, vignette: 0.22, grain: 0.026, zoom: 1 + punch };
  }
}
