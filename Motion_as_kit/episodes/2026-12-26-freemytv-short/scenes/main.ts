// Free My TV Short (theme `clicker`): a remote is the actor. Each press of its orange Home button repaints the wall with an IR
// wave and turns the screen panel above: the sponsored home (illustration), Google's own help line, the old screen switched off
// into a drawer (not uninstalled), the glass shelf, the picks, the repository, Original, the LG / Samsung catch, and the hook
// question again, so the last frame runs into the first. Pure functions of time.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { clamp, ease, TAU } from '@engine/util';
import { CpuLayer, Stage } from '@kit/_stage';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { beats, splitAt, FLIP_IN, FLIP_OUT, type PanelKind, type TL } from '@ep/tl';
import { Set3D, type Pose } from '@ep/stage3d';
import * as S from '@ep/screens';
import * as O from '@ep/overlay';

type C = CanvasRenderingContext2D;
/** caption chunks per line, and the words of each line that get the orange key pill (the first one found in a chunk) */
const PLAN = [[3, 2, 3, 2], [3, 4, 1, 2, 2], [2, 2, 2, 2, 2, 1], [3, 3, 3, 2], [2, 2, 2, 2, 2], [2, 2, 1, 2], [2, 2, 3], [2, 2, 2, 2, 2], [3, 3, 2]];
const KEYS = [['ad', 'tvs', 'home'], ['google', 'apps', 'sponsored'], ['free', 'switches', 'whole', 'home', 'instead'], ['tv', 'apps', 'clean', 'glass'],
  ['trending', 'apps', 'have', 'no', 'sponsored'], ['open', '7000', 'stars'], ['one', 'back'], ['catch', 'lg', 'samsung', 'home', 'stays'], ['ad', 'yours']];
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const card = (k: PanelKind) => k === 'help' || k === 'proof' || k === 'catch';
/** a button press: down in 90 ms (landing on p), held, then springs back a touch past rest */
const press = (x: number) => (x < -0.09 ? 0 : x < 0 ? ease.outQuad((x + 0.09) / 0.09) : x < 0.07 ? 1 : x < 0.32 ? 1 - ease.outBack((x - 0.07) / 0.25, 2.2) : 0);

export default class FreeMyTVShort extends Stage {
  private tl!: TL;
  private set3d!: Set3D;
  private bgL!: CpuLayer;
  private scratch!: C;
  private chunks: CapChunk[] = [];
  private irRest: [number, number] = [470, 1000];

  build() {
    const lines = this.ctx.lyrics.lines;
    this.tl = beats(lines, this.ctx.audio.duration);
    this.set3d = new Set3D();
    this.bgL = new CpuLayer(540, 960, 1);
    const sc = document.createElement('canvas'); sc.width = 540; sc.height = 960;
    this.scratch = sc.getContext('2d', { willReadFrequently: true })!;
    this.chunks = makeChunks(lines, this.tl.D - 0.35, { fam: S.B9, size: 68, maxW: 760, maxWords: 3, gap: 20, hold: 0.5, plan: PLAN });
    S.setLoop(this.tl.D);
    this.set3d.update(this.pose(0));
    this.irRest = this.set3d.project('ir');
  }

  /** index of the panel showing at t */
  private idx(t: number) {
    let i = 0;
    this.tl.panels.forEach((p, k) => { if (t >= p.swap) i = k; });
    return i;
  }

  /** times of the presses of one button */
  private presses(key: 'home' | 'ok') {
    const ps = this.tl.panels.filter((p) => p.press !== null && p.key === key).map((p) => p.press!);
    return key === 'home' ? [this.tl.hook, ...ps] : ps;
  }

  private pose(t: number): Pose {
    const tl = this.tl, P = tl.panels, i = this.idx(t), cur = P[i]!, next = P[i + 1];
    let turn = 0, push = 0;
    if (next?.turn && t >= next.swap - FLIP_OUT) {
      const k = clamp((t - (next.swap - FLIP_OUT)) / FLIP_OUT);
      turn = (Math.PI / 2) * (1 - Math.cos((k * Math.PI) / 2));
      push = 80 * Math.sin((k * Math.PI) / 2);
    } else if (cur.turn && t < cur.swap + FLIP_IN) {
      const k = clamp((t - cur.swap) / FLIP_IN);
      turn = -(Math.PI / 2) * (1 - ease.outBack(k, 1.1));
      push = 80 * (1 - ease.outQuad(k));
    }
    const home = Math.max(...this.presses('home').map((p) => press(t - p)), 0);
    const homeUp = Math.min(...this.presses('home').map((p) => press(t - p)), 0);
    const okp = Math.max(...this.presses('ok').map((p) => press(t - p)), 0);
    const ir = Math.max(...[...this.presses('home'), ...this.presses('ok')].map((p) => (t >= p ? Math.pow(0.5, (t - p) / 0.11) : 0)), 0);

    // the screen is never frozen: it floats on whole cycles of the loop and creeps forward while a beat holds; it stays
    // put where the ad leaps out of it and while the old screen drops into the drawer
    const still = cur.kind === 'stock' || cur.kind === 'ask' || cur.kind === 'switch';
    const since = t - (cur.kind === 'back' ? P[i - 1]!.swap : cur.swap);
    const hero = this.hero(t);
    let f = still ? 0 : 1 - 0.6 * hero;
    if (cur.kind === 'shelf') f *= clamp((t - tl.split[3]!) / 0.4);
    const u = (t / tl.D) * TAU;
    const io = (x: number) => ease.inOutCubic(clamp(x));
    if (!still) push += (card(cur.kind) ? 50 : 80) * ease.outCubic(clamp(since / 3)) * (1 - hero);
    let px = 30 * hero, ps = 1 + 0.07 * hero;
    const py = hero * (card(cur.kind) ? 80 : 90) - 6 * f * Math.sin(6 * u);
    // slow push-ins on the beats that would otherwise sit still; each one resets under the next flip
    if (cur.kind === 'stock') ps *= 1 + 0.06 * this.hookPush(t);
    if (cur.kind === 'help') ps *= 1 + 0.045 * io((t - cur.swap - 0.5) / 1.6);
    // the catch smashes in; the star count lands with a thud
    if (cur.kind === 'catch') {
      const a = t - cur.swap;
      ps *= (1 + 0.25 * (1 - ease.outBack(clamp(a / 0.22)))) * (1 + 0.05 * io((a - 1.3) / 1.6));
      px += 16 * Math.sin(a * 80) * Math.exp(-a * 12);
    }
    const thud = t - tl.stars - 0.22;
    if (cur.kind === 'proof' && thud > 0) px += 7 * Math.sin(thud * 70) * Math.exp(-thud * 10);

    // the remote steps away while the screen is the star, and behind the subscribe card
    const dropY = 640 * Math.max(0, ...tl.away.map(([a, b]) => io((t - a) / 0.42) - io((t - b) / 0.44)));
    return {
      turn, push, px, py, ps, rx: 0.018 * f * Math.sin(4 * u), ry: 0.06 * f * Math.sin(5 * u),
      form: card(cur.kind) ? 'card' : 'tv', cardDark: cur.kind === 'proof',
      home: home || homeUp, okp, dn: press(t - tl.move), dropY, ir,
      sway: 0.03 * Math.sin(8 * u), yaw: 0.085 * Math.sin(2 * u),
    };
  }

  /** 0..1: the screen comes forward for its big moments */
  private hero(t: number) {
    return Math.max(0, ...this.tl.hero.map(([a, b]) => ease.inOutCubic(clamp((t - a) / 0.45)) - ease.inOutCubic(clamp((t - b) / 0.35))));
  }

  /** how far the sponsored banner has leapt out of the screen: already out at frame 0, and out again once the subscribe
   *  card has left, held to the end */
  private popK(t: number) {
    const tl = this.tl, k = tl.panels[this.idx(t)]!.kind;
    if (k === 'stock') return 1 - ease.inOutCubic(clamp((t - tl.popEnd) / 0.36));
    if (k === 'ask') return t < tl.sub1 - 0.02 ? 0 : ease.outBack(clamp((t - tl.sub1 + 0.02) / 0.24), 2.2);
    return 0;
  }

  /** 0..1: the hook's slow push-in (frame 0 stays at rest) */
  private hookPush(t: number) {
    return ease.inOutCubic(clamp((t - 0.9) / 1.3));
  }

  /** the banner punches as the voice says "ad", then comes forward with the push-in */
  private punch(t: number) {
    const a = t - this.tl.punch;
    if (a < 0 || this.tl.panels[this.idx(t)]!.kind !== 'stock') return 0;
    return 0.06 * (a < 0.07 ? a / 0.07 : Math.pow(0.5, (a - 0.07) / 0.09)) + 0.05 * this.hookPush(t);
  }

  private drawPanel(t: number) {
    const tl = this.tl, p = tl.panels[this.idx(t)]!, k = p.kind, age = t - p.swap;
    if (card(k)) {
      const c = this.set3d.card.ctx;
      if (k === 'help') S.drawHelp(c, t, { land: age >= FLIP_IN, under: (t - tl.appsOnly) / 0.35, swipe: (t - tl.content) / 0.3, pulse: t - tl.hl0 });
      else if (k === 'proof') S.drawProof(c, t, { mit: t - tl.mit, stars: t - tl.stars, ring: t - tl.starsRing });
      else S.drawCatch(c, t, { lg: t - tl.lg, sams: t - tl.sams, stays: t - tl.stays });
      this.set3d.card.tex.needsUpdate = true;
      return;
    }
    const c = this.set3d.screen.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    if (k === 'stock' || k === 'ask') S.drawStock(c, t, { banner: this.popK(t) <= 0, mark: k === 'stock' ? t - tl.mark : 0 });
    else if (k === 'switch') {
      if (t < tl.drop + 0.06) {
        // the old home dims behind the switch, then goes dark once it is thrown
        const appear = clamp((t - p.swap - 0.05) / 0.3);
        S.drawStock(c, t, { dim: Math.max(0.55 * appear, clamp((t - tl.off - 0.05) / 0.25)) });
        O.toggle(c, (t - tl.off) / 0.22, appear * clamp((tl.drop - t) / 0.08));
      } else S.drawPowerOff(c, (t - tl.drop - 0.06) / 0.34);
    } else if (k === 'shelf') {
      const z = clamp((t - tl.push) / 0.36);
      if (t < tl.push) {
        // BEFORE | AFTER: the old home left of the divider, Free My TV right of it
        const f = splitAt(tl.split, t);
        if (f > 0) S.drawStock(c, t, { tabs: false });
        if (f < 1) { c.save(); c.beginPath(); c.rect(S.SW * f, 0, S.SW * (1 - f), S.SH); c.clip(); S.drawFreeHome(c, t); c.restore(); }
        O.divider(c, f);
        const fade = 1 - clamp(age / 0.08);
        if (fade > 0) { c.fillStyle = `rgba(7,8,10,${fade})`; c.fillRect(0, 0, S.SW, S.SH); }
      } else if (z < 0.5) {
        // then a push into its shelf: a match cut at full speed, no crossfade
        const q = ease.inQuad(z * 2);
        c.save(); c.translate(428, 430); c.scale(1 + 0.9 * q, 1 + 0.9 * q); c.translate(-428, -430);
        S.drawFreeHome(c, t);
        c.restore();
      } else {
        const q = ease.outCubic((z - 0.5) * 2);
        c.save(); c.translate(428, 370); c.scale(1.22 - 0.22 * q, 1.22 - 0.22 * q); c.translate(-428, -370);
        S.drawShelf(c, t, t - tl.glass, t - tl.banners);
        c.restore();
      }
    } else if (k === 'picks') S.drawPicks(c, t, { in: age + 0.06, from: t - tl.from, step1: t - tl.step1, step2: t - tl.step2, ghost: t - tl.ghost, cross: t - tl.cross, zero: t - tl.zero });
    else if (k === 'menu') S.drawMenu(c, t, ease.inOutCubic(clamp((t - tl.move - 0.02) / 0.2)), t - tl.ok);
    else {
      // back: the old home wipes back over the menu, and the chip names it
      const w = ease.inOutCubic(clamp(age / 0.15));
      if (w < 1) S.drawMenu(c, t, 1, t - tl.ok);
      c.save(); c.beginPath(); c.rect(0, 0, S.SW * w, S.SH); c.clip(); S.drawStock(c, t); c.restore();
      if (w < 1) { c.fillStyle = '#ffffff'; c.fillRect(S.SW * w - 4, 0, 8, S.SH); }
      O.originalChip(c, (age - 0.04) / 0.26);
    }
    this.set3d.screen.tex.needsUpdate = true;
  }

  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    const L = this.bgL, c = L.ctx;
    c.setTransform(0.5, 0, 0, 0.5, 0, 0);
    O.backdrop(c, this.scratch, f.t, this.tl, this.irRest);
    this.ctx.comp.draw(this.ctx.renderer, L.upload(), out);
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    this.drawPanel(f.t);
    this.set3d.update(this.pose(f.t));
    this.set3d.render(this.ctx.renderer, out);
  }

  override draw(c: C, f: Frame) {
    const t = f.t, tl = this.tl, p = tl.panels[this.idx(t)]!;
    O.headline(c, t, tl);
    O.badge(c);
    O.illustration(c);

    // the drawer of the switch beat
    if (p.kind === 'switch' || (p.kind === 'shelf' && t < tl.cabOut + 0.36)) {
      const up = ease.outCubic(clamp((t - tl.cab) / 0.3)) * (1 - ease.inCubic(clamp((t - tl.cabOut) / 0.34)));
      const open = ease.inOutQuad(clamp((t - tl.cab - 0.16) / 0.26)) * (1 - ease.inQuad(clamp((t - tl.shut) / 0.16)));
      const fall = t >= tl.drop && t < tl.shut + 0.16 ? clamp((t - tl.drop) / Math.max(0.2, tl.shut - tl.drop)) : 0;
      O.drawer(c, t, up, open, fall, (t - tl.shut - 0.16) / 0.22);
    }
    O.popAd(c, t, tl.D, this.popK(t), this.punch(t));
    O.chipFlight(c, t, tl);
    // the gold burst around the star count, on the card at its hero size
    O.burst(c, t - tl.stars - 0.2, 500, 780);

    // the remote speaks: a ripple on the button it pressed
    const homeP = this.set3d.project('home'), okPt = this.set3d.project('ok'), dnPt = this.set3d.project('dn');
    for (const a of this.presses('home')) O.ripple(c, t - a, homeP[0], homeP[1], 80);
    for (const a of this.presses('ok')) O.ripple(c, t - a, okPt[0], okPt[1], 44);
    O.ripple(c, t - tl.move, dnPt[0], dnPt[1], 24);
  }

  override top(c: C, f: Frame) {
    const t = f.t;
    subscribe(c, t, this.tl.sub0, this.tl.sub1, { x: 470, y: 1200, s: 0.88 });
    c.setTransform(1, 0, 0, 1, 0, 0);
    let key = -1;
    drawCaps(c, this.chunks, t, {
      cx: 482, y: 1462, rise: 18,
      before: (ctx, box, chunk) => {
        const line = chunk.words[0]!.line;
        key = chunk.words.findIndex((w) => KEYS[line]!.includes(norm(w.w)));
        ctx.globalAlpha = box.a;
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; S.rr(ctx, box.x - 26, box.y - box.size * 0.9 + 10, box.w + 52, box.size * 1.3, 30); ctx.fill();
        ctx.fillStyle = 'rgba(20,20,22,0.95)'; S.rr(ctx, box.x - 28, box.y - box.size * 0.92, box.w + 56, box.size * 1.3, 30); ctx.fill();
        ctx.globalAlpha = 1;
      },
      word: (ctx, d) => {
        ctx.globalAlpha = d.a;
        if (d.index === key) {
          // the key word is a little button: it goes down as the word is said
          const down = d.state === 'on' && d.age < 0.11 ? 5 : 0;
          const y0 = d.y - d.size * 0.86, h = d.size * 1.14;
          ctx.fillStyle = '#b8431f'; S.rr(ctx, d.x - 12, y0 + 7, d.w + 24, h, 20); ctx.fill();
          ctx.fillStyle = d.state === 'future' ? '#d9724f' : '#ff6a3d'; S.rr(ctx, d.x - 12, y0 + down, d.w + 24, h, 20); ctx.fill();
          S.txt(ctx, d.s, d.x, d.y + down, d.size, S.B9, '#141416');
        } else {
          ctx.globalAlpha = d.a * (d.state === 'future' ? 0.42 : 1);
          S.txt(ctx, d.s, d.x, d.y, d.size, S.B9, d.state === 'on' ? '#ffffff' : '#f3efe6');
        }
        ctx.globalAlpha = 1;
      },
    });
  }

  override post(): PostOverrides {
    return { bloom: 0.12, bloomThreshold: 1.25, halation: 0.03, vignette: 0.14, grain: 0.028, ca: 0.35 };
  }
}
