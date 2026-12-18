// The Cloud Lab Short: ONE paper cloud in seven lights (theme `papercut`, see papercut.ts). The look is made of layers of cut paper with parallax; every beat is
// anchored to a spoken word with take(), so a script edit only needs the anchors to still exist.
//   0.0   the white-paper cloud (the form alone), a parallax sweep; "One cloud."
//   1.4   "Seven lights.": seven paper discs (the light picker) pop in, one tick each
//   2.5   "Watch the shape.": scissors cut a dotted line around the cloud
//   3.8   the seven names, one light each, 3 beats apart: an iris of the new look grows from its sun; the README's own scene({ cloud, lighting, seed }) call
//         changes one word; the disc of the light lifts
//  14.2   "Same seed, same shape.": the lights collapse into the cloud, the cut line pulses, the call's constants are highlighted
//  15.9   "Only the light changes.": the lighting word and the discs run through the seven again, the cloud does not move
//  17.8   "That's Cloud Lab": the wordmark drops in, 'github.com/lovisdotio/cloud-lab' (the source)
//  21.9   "Eight kinds of cloud": eight small paper clouds (cut from the project's own density volumes of the eight families)
//  24.0   "copy one folder and serve it": the engine/ folder is copied, a tag says over HTTP
//  26.1   "The catch": two hang tags swing in (WebGL 2 only / no frame rate in the README)
//  30.7   the subscribe card; it leaves before the end; the plate is the opening frame again (a loop)
// The pictures are an ILLUSTRATION (tagged): paper cut from the project's own seed-18 cumulus density volume, coloured from the seven rigs' own colours.
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { subscribe } from '@kit/_subscribe';
import { lab } from '@kit/_ui';
import {
  PaperStage, type C, type Cam,
  INK, INK2, GRAPH, ASH, BONE, GOLD, EMBER, ROSE, ICE, HEAD, HEADW, MONO, MONOB, F, SAFE_CX,
  clamp, ease, hash, lerp, springStep, TAU, rr, rgb, mix, ob, pr, punch, font, measure, warp,
} from '@ep/papercut';

const ORDER = ['alpine', 'silver', 'dawn', 'gold', 'ember', 'storm', 'moon'];
const MONO6 = F.mono(600);
const CODE_Y = 1244;

export default class CloudLabShort extends PaperStage {
  override capPlan = [[2, 2, 3], [2], [2], [2], [2], [1], [2], [1], [2, 2, 2, 2], [3, 3, 2, 3], [2, 2, 3, 3, 3], [2, 2, 2, 3, 2, 2], [3, 4]];
  nameT: number[] = [];
  sameT = 0; cycT0 = 0; cycT1 = 0; cycDt = 0.2;
  tDiscs0 = 0; tDiscOut = 0; tCut0 = 0; tCutOut = 0; tCard0 = 0; tCard1 = 0; tWm0 = 0; tWm1 = 0; tFam0 = 0; tFam1 = 0; tFold0 = 0; tFold1 = 0; tTag1 = 0; tTag2 = 0; tTagOut = 0; tSub0 = 0; tSub1 = 0;

  build() {
    const J = this.A.J;
    this.take('One cloud', [['h_one', 'one'], ['h_cloud', 'cloud'], ['h_seven', 'seven'], ['h_lights', 'lights'], ['h_watch', 'watch'], ['h_shape', 'shape']]);
    this.take('Same seed', [['r_same', 'same'], ['r_seed', 'seed'], ['r_same2', 'same', 1], ['r_shape', 'shape'], ['r_only', 'only'], ['r_light', 'light'], ['r_changes', 'changes']]);
    this.take("That's Cloud Lab", [['c_cloud', 'cloud'], ['c_lab', 'lab'], ['c_free', 'free'], ['c_browser', 'browser']]);
    this.take('Eight kinds', [['f_eight', 'eight'], ['f_kinds', 'kinds'], ['f_cloud', 'cloud'], ['f_no', 'no'], ['f_build', 'build'], ['f_copy', 'copy'], ['f_folder', 'folder'], ['f_serve', 'serve']]);
    this.take('The catch', [['k_catch', 'catch'], ['k_needs', 'needs'], ['k_webgl', 'webgl'], ['k_readme', 'readme'], ['k_gives', 'gives'], ['k_frame', 'frame'], ['k_rate', 'rate']]);
    this.take('Subscribe for', [['s_sub', 'subscribe'], ['s_day', 'day']]);

    this.nameT = ORDER.map((_, i) => this.ls(i + 1));
    this.steps = [{ t: -1, look: 'neutral', dur: 1, cx: 470, cy: 800 }];
    ORDER.forEach((nm, i) => { const s = J.looks[nm]!.sun_xy!; this.steps.push({ t: this.nameT[i]! - 0.07, look: nm, dur: 0.64, cx: s[0], cy: s[1] }); });
    this.sameT = this.s('r_same');
    this.steps.push({ t: this.sameT - 0.12, look: 'neutral', dur: 0.9, cx: 470, cy: 800, mode: 'shrink' });
    this.cycT0 = this.s('r_only'); this.cycT1 = this.e('r_changes') - 0.05; this.cycDt = (this.cycT1 - this.cycT0) / 7;

    this.tDiscs0 = this.s('h_seven') + 0.03; this.tDiscOut = this.ls(9) - 0.06;
    this.tCut0 = this.s('h_watch') - 0.12; this.tCutOut = this.ls(10) - 0.5;
    this.tCard0 = this.nameT[0]! - 0.02; this.tCard1 = this.e('r_changes') + 0.25;
    this.tWm0 = this.ls(9) + 0.02; this.tWm1 = this.ls(10) - 0.35;
    this.tFam0 = this.s('f_eight') + 0.1; this.tFam1 = this.ls(11) - 0.25;
    this.tFold0 = this.s('f_copy') - 0.4; this.tFold1 = this.ls(11) - 0.2;
    this.tTag1 = this.s('k_needs') - 0.3; this.tTag2 = this.s('k_gives') - 0.1; this.tTagOut = this.s('s_sub') - 0.95;
    this.tSub0 = this.s('s_sub') - 0.9; this.tSub1 = this.ctx.end - 0.75;
  }

  /** which light the picker / the call shows at t: idx 0..6, or -1 for none; t0 = when it switched */
  activeAt(t: number) {
    if (t >= this.nameT[0]! && t < this.sameT) { let i = 0; for (let k = 0; k < 7; k++) if (t >= this.nameT[k]!) i = k; return { idx: i, t0: this.nameT[i]! }; }
    if (t >= this.cycT0 && t < this.cycT1) { const k = Math.min(6, Math.floor((t - this.cycT0) / this.cycDt)); return { idx: k, t0: this.cycT0 + k * this.cycDt }; }
    return { idx: -1, t0: t < this.nameT[0]! ? -10 : t < this.cycT0 ? this.sameT : this.cycT1 };
  }
  idAt(i: number) { return i >= 0 ? ORDER[i]! : '…'; }

  // ------------------------------------------------------------------ the world and the cut line
  override draw(c: C, f: Frame) {
    const t = f.t, cam = this.camAt(t);
    this.drawWorld(c, t, cam);
    this.cutLine(c, t, cam);
  }

  cutLine(c: C, t: number, cam: Cam) {
    const D = 1.15, p = ease.inOutCubic(clamp((t - this.tCut0) / D));
    if (p <= 0) return;
    let a = t < this.tCut0 + D ? 1 : 0.6;
    const ts = this.s('r_shape');
    if (t >= ts) a = Math.min(1, a + 0.4 * Math.pow(0.5, (t - ts) / 0.4));
    if (t >= this.sameT) a = Math.max(a, Math.min(1, 0.85 * Math.pow(0.5, (t - this.sameT) / 1.4) + 0.5));
    a *= 1 - pr(t, this.tCutOut, this.tCutOut + 0.5, ease.inCubic);
    const act = this.activeAt(t), tint = act.idx >= 0 && t >= this.cycT0 ? this.A.J.looks[ORDER[act.idx]!]!.accent : BONE;
    const head = this.drawOutline(c, t, cam, p, a, t * 14, tint);
    if (head && p < 1) {
      const open = 0.5 + 0.5 * Math.sin(TAU * 7 * t);
      this.scissors(c, head[0], head[1], head[2], open, clamp((t - this.tCut0) / 0.12));
    }
  }

  // ------------------------------------------------------------------ on top: tag, picker, call, wordmark, small clouds, folder, tags, card, captions
  override top(c: C, f: Frame) {
    const t = f.t, cam = this.camAt(t);
    this.illustration(c, t);
    // the furniture floats in front of the cloud: it follows the camera a little, so it has depth too
    c.save(); c.translate(-cam.x * 0.9, -cam.y * 0.9);
    this.discs(c, t);
    this.codeCard(c, t);
    this.wordmark(c, t);
    this.family(c, t);
    this.folder(c, t);
    this.catchTags(c, t);
    c.restore();
    this.captions(c, t, 1460, SAFE_CX);
    if (t >= this.tSub0) subscribe(c, t, this.tSub0, this.tSub1, { x: SAFE_CX, y: 1185, s: 0.95, dark: true });
  }

  illustration(c: C, t: number) {
    const a = pr(t, 0.45, 0.8) * (1 - pr(t, this.ctx.end - 1.0, this.ctx.end - 0.6));
    if (a <= 0.003) return;
    const s = "ILLUSTRATION · CUT FROM CLOUD LAB'S DATA", w = measure(s, MONOB, 28, 1.5) + 40;
    this.card(c, 46 + w / 2, 180, w, 54, { rot: -0.012, a, r: 10 });
    c.save(); c.globalAlpha = a; lab(c, s, 66, 190, 28, MONOB, INK, { sp: 1.5 }); c.restore();
  }

  /** the light picker: seven paper discs, each a swatch of one rig's sky; the active one lifts */
  discs(c: C, t: number) {
    const J = this.A.J, act = this.activeAt(t);
    for (let i = 0; i < 7; i++) {
      const k = clamp((t - (this.tDiscs0 + i * 0.075)) / 0.32);
      if (k <= 0) continue;
      const out = ease.inCubic(clamp((t - this.tDiscOut - i * 0.03) / 0.32));
      if (out >= 1) continue;
      const lk = J.looks[ORDER[i]!]!, on = act.idx === i;
      const lift = on ? ob(clamp((t - act.t0) / 0.22)) : 0;
      const x = SAFE_CX + (i - 3) * 118, y = 296 - out * 190 - 12 * lift + 1.6 * Math.sin(t * 1.7 + i), r = 33 * (1 + 0.26 * lift) * ob(k);
      c.save(); c.globalAlpha = 1 - out;
      c.fillStyle = `rgba(6,10,30,${0.28 + 0.1 * lift})`; c.beginPath(); c.arc(x + 3 + 2 * lift, y + 7 + 5 * lift, r, 0, TAU); c.fill();
      const g = c.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, lk.sky[0]!); g.addColorStop(0.55, lk.sky[1]!); g.addColorStop(1, lk.sky[2]!);
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      c.strokeStyle = rgb(BONE, on ? 1 : 0.85); c.lineWidth = on ? 5 : 3.5; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
      if (lk.sun_xy) { c.fillStyle = lk.sun; c.beginPath(); c.arc(x + (lk.sun_xy[0] - 482) * 0.03, y - (700 - lk.sun_xy[1]) * 0.03 + 2, 5.5, 0, TAU); c.fill(); }
      c.restore();
    }
  }

  /** the README's own call, one word of which changes with the light */
  codeCard(c: C, t: number) {
    const t0 = this.tCard0, t1 = this.tCard1;
    if (t < t0 || t > t1 + 0.6) return;
    const kin = clamp((t - t0) / 0.6), kout = ease.inCubic(clamp((t - t1) / 0.45));
    const w = 540, h = 240, x = SAFE_CX, y = CODE_Y + (1 - ob(kin)) * 130 + kout * 240 + 2.6 * Math.sin(t * 1.15), rot = -0.02 + (1 - ob(kin)) * 0.05 + kout * 0.05 + 0.005 * Math.sin(t * 0.9 + 1);
    const act = this.activeAt(t), J = this.A.J;
    c.save(); c.translate(x, y); c.rotate(rot);
    this.card(c, -w / 2 + 112, -h / 2 - 17, 214, 54, { r: 10, lift: 0.6 });                  // the README tab
    lab(c, 'README.md', -w / 2 + 112, -h / 2 - 7, 28, MONOB, INK, { align: 'center', sp: 0.5 });
    this.card(c, 0, 0, w, h);
    const lx = -w / 2 + 34, ly = -h / 2 + 52, lh = 42, adv = 19.2;
    c.font = font(MONO6, 32); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const seg = (s: string, col: string, px: number, py: number) => { c.fillStyle = col; c.fillText(s, px, py); return px + s.length * adv; };
    // highlighter swipes: the constants while "same seed, same shape", the call's light while "only the light changes"
    const sw = (row: number, k: number, col: string) => { if (k > 0) { c.fillStyle = col; rr(c, lx - 14, ly + row * lh - 29, (w - 40) * ease.outCubic(k), 40, 8); c.fill(); } };
    const kc = clamp((t - this.s('r_seed') + 0.05) / 0.35) * (1 - pr(t, this.cycT0 - 0.1, this.cycT0 + 0.2));
    sw(1, kc, rgb(GOLD, 0.5)); sw(3, clamp((t - this.s('r_seed') - 0.1) / 0.35) * (1 - pr(t, this.cycT0 - 0.1, this.cycT0 + 0.2)), rgb(GOLD, 0.5));
    seg('scene', INK2, lx, ly); seg('({', INK, lx + 5 * adv, ly);
    seg('  cloud: ', GRAPH, lx, ly + lh); seg("'cumulus'", INK2, lx + 9 * adv, ly + lh); seg(',', INK, lx + 18 * adv, ly + lh);
    seg('  lighting: ', GRAPH, lx, ly + 2 * lh);
    const vx = lx + 12 * adv, id = this.idAt(act.idx);
    const prevId = this.idAt(act.idx >= 0 ? act.idx - 1 : 6);
    const kf = ease.outCubic(clamp((t - act.t0) / 0.2));
    const wNew = (id.length + 2) * adv + 20, wOld = (prevId.length + 2) * adv + 20, wc = lerp(wOld, wNew, kf);
    const accent = act.idx >= 0 ? J.looks[id]!.accent : ASH;
    c.save(); c.beginPath(); c.rect(vx - 14, ly + 2 * lh - 38, wc + 40, 56); c.clip();
    c.fillStyle = act.idx >= 0 ? rgb(accent, 0.9) : 'rgba(157,180,224,0.35)'; rr(c, vx - 10, ly + 2 * lh - 29, wc, 40, 10); c.fill();
    c.globalAlpha = 1 - kf; seg(`'${prevId}'`, INK, vx, ly + 2 * lh - 34 * kf);
    c.globalAlpha = kf; seg(act.idx >= 0 ? `'${id}'` : `'…'`, INK, vx, ly + 2 * lh + 34 * (1 - kf));
    c.restore();
    seg(',', INK, vx + wc - 8, ly + 2 * lh);
    seg('  seed: ', GRAPH, lx, ly + 3 * lh); seg('18', ROSE, lx + 8 * adv, ly + 3 * lh);
    seg('})', INK, lx, ly + 4 * lh);
    c.restore();
  }

  /** CLOUD LAB cut from paper, letter by letter */
  wordmark(c: C, t: number) {
    if (t < this.tWm0 - 0.05 || t > this.tWm1 + 1.2) return;
    const s = 'CLOUD LAB', size = 124, y0 = 470, tot = measure(s, HEADW, size, 4);
    let x = SAFE_CX - tot / 2;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i]!, wch = measure(ch, HEADW, size, 4), cxl = x + wch / 2; x += wch;
      if (ch === ' ') continue;
      const ti = this.tWm0 + i * 0.055, k = clamp((t - ti) / 0.5), out = ease.inCubic(clamp((t - this.tWm1 - i * 0.03) / 0.4));
      if (k <= 0 || out >= 1) continue;
      const fall = (1 - ob(k)) * -240 - out * 260 + 4.5 * Math.sin((TAU * t) / 1.7 + i * 0.6) * clamp((t - ti - 0.5) / 0.4), rot = (hash(i, 3) - 0.5) * 0.4 * (1 - ob(k)) + out * (hash(i, 5) - 0.5) * 0.6 + 0.012 * Math.sin((TAU * t) / 2.3 + i);
      this.cut(c, ch, cxl, y0 + fall, size, HEADW, i >= 6 ? GOLD : BONE, { a: clamp(k * 6) * (1 - out), rot, sc: 1 });
    }
    const k2 = pr(t, this.s('c_free') - 0.15, this.s('c_free') + 0.2), o2 = 1 - pr(t, this.tWm1, this.tWm1 + 0.3);
    if (k2 > 0.003 && o2 > 0.003) {
      const src = 'github.com/lovisdotio/cloud-lab', w = measure(src, MONOB, 30, 0.5) + 44, yy = 548 + (1 - ob(k2)) * 26;
      this.card(c, SAFE_CX, yy, w, 58, { a: k2 * o2, r: 12, rot: 0.008 });
      c.save(); c.globalAlpha = k2 * o2; lab(c, src, SAFE_CX, yy + 10, 30, MONOB, INK, { align: 'center', sp: 0.5 }); c.restore();
    }
  }

  /** eight small paper clouds, cut from the project's own density volumes of the eight families */
  family(c: C, t: number) {
    const A = this.A;
    if (!A.fam.length || t < this.tFam0 - 0.05 || t > this.tFam1 + 0.8) return;
    for (let i = 0; i < 8; i++) {
      const b = A.fam[i]; if (!b) continue;
      const k = clamp((t - (this.tFam0 + i * 0.105)) / 0.4), out = ease.inCubic(clamp((t - this.tFam1 - i * 0.04) / 0.4));
      if (k <= 0 || out >= 1) continue;
      const col = i % 4, row = (i / 4) | 0, x1 = SAFE_CX + (col - 1.5) * 214, y1 = 330 + row * 168 - out * 240, s = (0.62 + 0.38 * ob(k)) * (1 - 0.1 * out);
      // dealt like cards: each flies in from the upper right, turning, and lands with a little overshoot
      const f = ob(k), x = x1 + (1 - f) * 640, y = y1 - (1 - f) * 300;
      const rot = Math.sin(t * 1.3 + i * 1.7) * 0.012 + (1 - ease.outCubic(k)) * (0.9 + 0.1 * hash(i, 9));
      c.save(); c.globalAlpha = clamp(k * 5) * (1 - out); c.translate(x, y); c.rotate(rot); c.scale(s, s);
      c.drawImage(b, -b.width / 2, -b.height / 2, b.width, b.height);
      c.restore();
    }
  }

  /** the engine/ folder, copied; a tag says it is served over HTTP */
  folder(c: C, t: number) {
    if (t < this.tFold0 || t > this.tFold1 + 0.6) return;
    const k = clamp((t - this.tFold0) / 0.5), out = ease.inCubic(clamp((t - this.tFold1) / 0.4));
    const kc = ease.outBack(clamp((t - this.s('f_copy')) / 0.5));
    const x = SAFE_CX - 70 * kc, y = CODE_Y + 10 + (1 - ob(k)) * 190 + out * 240 + 3 * Math.sin(t * 1.3);
    const drawFolder = (ox: number, oy: number, tint: number, label: boolean, a: number) => {
      c.save(); c.translate(x + ox, y + oy); c.globalAlpha = a;
      const w = 340, h = 230, col = (s: string) => mix(s, '#8A6A2E', tint);
      c.fillStyle = 'rgba(6,10,30,0.26)'; rr(c, -w / 2 + 6, -h / 2 + 12, w, h, 18); c.fill();
      c.fillStyle = col('#E7B866'); rr(c, -w / 2, -h / 2, w, h, 18); c.fill();
      c.fillStyle = col('#E7B866'); rr(c, -w / 2, -h / 2 - 30, 128, 44, [14, 14, 0, 0]); c.fill();
      c.fillStyle = col('#F4D08C'); rr(c, -w / 2, -h / 2 + 34, w, h - 34, 16); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2; rr(c, -w / 2 + 1, -h / 2 + 35, w - 2, h - 36, 15); c.stroke();
      if (label) { c.fillStyle = BONE; rr(c, -112, -4, 224, 66, 10); c.fill(); lab(c, 'engine/', 0, 40, 40, MONOB, INK, { align: 'center', sp: 0.5 }); }
      c.restore();
    };
    c.save();
    if (kc > 0) drawFolder(150 * kc, 20 * kc, 0.25, false, 1);                         // the copy slides out from behind
    drawFolder(0, 0, 0, true, 1);
    const ks = ob(clamp((t - this.s('f_serve') + 0.05) / 0.3));
    if (ks > 0.003) {
      const tx = SAFE_CX + 150, ty = CODE_Y - 130 + (1 - ks) * 30, w = 330;
      this.card(c, tx, ty, w, 58, { rot: 0.07, fill: ICE, a: clamp(ks * 3), r: 12 });
      c.globalAlpha = clamp(ks * 3); c.save(); c.translate(tx, ty); c.rotate(0.07); lab(c, 'SERVE OVER HTTP', 0, 10, 28, MONOB, INK, { align: 'center', sp: 0.5 }); c.restore();
    }
    c.restore();
  }

  /** two hang tags swing in for the catch */
  catchTags(c: C, t: number) {
    const tag = (t0: number, ax: number, label: string, big: string, ph: number) => {
      const age = t - t0; if (age < 0) return;
      const out = ease.inCubic(clamp((t - this.tTagOut) / 0.4)); if (out >= 1) return;
      const drop = ob(clamp(age / 0.55)), w = 410, h = 196, L = 262;
      const ang = 0.17 * Math.exp(-age * 1.35) * Math.cos(TAU * 0.95 * age + ph) * clamp(age / 0.2);
      c.save(); c.translate(ax, -10 - (1 - drop) * 420 - out * 520); c.rotate(ang);
      c.strokeStyle = rgb(BONE, 0.9); c.lineWidth = 3.5; c.beginPath(); c.moveTo(0, -90); c.lineTo(0, L + 24); c.stroke();
      this.card(c, 0, L + h / 2, w, h, { r: 16 });
      c.fillStyle = ROSE; rr(c, -w / 2, L, w, 16, [16, 16, 0, 0]); c.fill();
      c.fillStyle = INK2; c.beginPath(); c.arc(0, L + 34, 10, 0, TAU); c.fill();
      lab(c, label, 0, L + 92, 28, MONOB, ROSE, { align: 'center', sp: 1 });
      c.font = font(HEAD, 46); c.textAlign = 'center'; c.fillStyle = INK; c.fillText(big, 0, L + 150);
      c.restore();
    };
    tag(this.tTag1, SAFE_CX - 220, 'THE CATCH', 'WEBGL 2 ONLY', 0);
    tag(this.tTag2, SAFE_CX + 220, 'THE README GIVES', 'NO FRAME RATE', 1.3);
  }

  // ------------------------------------------------------------------ small things that belong to one look
  override accentsBack(c: C, nm: string, t: number, cam: Cam) {
    if (nm === 'moon') this.stars(c, t, cam);
    else if (nm === 'storm') this.bolt(c, t, cam);
  }
  override accentsFront(c: C, nm: string, t: number, cam: Cam) {
    if (nm === 'storm') { this.rain(c, t); this.flash(c, t); }
    else if (nm === 'ember') this.embers(c, t, cam);
    else if (nm === 'gold') this.motes(c, t, cam);
  }
  /** paper stars that twinkle */
  stars(c: C, t: number, cam: Cam) {
    c.save(); c.fillStyle = BONE;
    for (let i = 0; i < 40; i++) {
      const x = hash(i, 1, 11) * 1100 - 10, y = 40 + hash(i, 2, 11) * 640, s = 2.4 + hash(i, 3, 11) * 4.2;
      const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(TAU * (0.25 + 0.7 * hash(i, 4, 11)) * t + hash(i, 5, 11) * TAU));
      const [X, Y] = warp(x, y, 0.08 + 0.1 * hash(i, 6, 11), 0.2, cam);
      c.globalAlpha = tw * 0.9; c.beginPath();
      c.moveTo(X, Y - s * 1.9); c.lineTo(X + s * 0.45, Y - s * 0.45); c.lineTo(X + s * 1.9, Y); c.lineTo(X + s * 0.45, Y + s * 0.45);
      c.lineTo(X, Y + s * 1.9); c.lineTo(X - s * 0.45, Y + s * 0.45); c.lineTo(X - s * 1.9, Y); c.lineTo(X - s * 0.45, Y - s * 0.45); c.closePath(); c.fill();
    }
    c.restore();
  }
  /** a cut-paper lightning bolt, behind the cloud, 0.6 s into the storm */
  bolt(c: C, t: number, cam: Cam) {
    const age = t - (this.nameT[5]! + 0.62);
    if (age < 0 || age > 0.3) return;
    const a = age < 0.12 ? 1 : 1 - (age - 0.12) / 0.18;
    const pts: [number, number][] = []; let x = 580;
    for (let i = 0; i <= 7; i++) { pts.push(warp(x, 110 + i * 64, 0.3, 0.3, cam)); x += (hash(i, 7, 13) - 0.5) * 130; }
    c.save(); c.lineJoin = 'round'; c.lineCap = 'round'; c.globalAlpha = a;
    const path = () => { c.beginPath(); pts.forEach(([X, Y], i) => (i ? c.lineTo(X, Y) : c.moveTo(X, Y))); };
    c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(190,215,255,0.45)'; c.lineWidth = 26; path(); c.stroke();
    c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(6,10,30,0.3)'; c.strokeStyle = '#FFF4D0'; c.lineWidth = 8; path(); c.stroke();
    c.restore();
  }
  flash(c: C, t: number) {
    const age = t - (this.nameT[5]! + 0.62);
    if (age < 0 || age > 0.4) return;
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(190,215,255,${0.26 * Math.exp(-age / 0.07)})`; c.fillRect(0, 0, W, H); c.restore();
  }
  /** rain as thin paper strips, leaning with the wind */
  rain(c: C, t: number) {
    c.save(); c.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const dep = hash(i, 1, 17), sp = 1000 + 900 * dep, len = 50 + 90 * dep;
      const u = (hash(i, 3, 17) * 2300 + sp * t) % 2300, y = u - 150, x = hash(i, 2, 17) * 1400 - 150 - 0.2 * u;
      c.strokeStyle = `rgba(225,236,240,${0.14 + 0.2 * dep})`; c.lineWidth = 2 + 1.6 * dep;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 0.2 * len, y + len); c.stroke();
    }
    c.restore();
  }
  /** embers rising from the horizon */
  embers(c: C, t: number, cam: Cam) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const sp = 40 + 70 * hash(i, 1, 19), r = 2 + 3.2 * hash(i, 4, 19), u = (hash(i, 3, 19) * 1400 + sp * t) % 1400;
      const [X, Y] = warp(hash(i, 2, 19) * 1000 + 40 + 26 * Math.sin(t * 0.8 + i * 1.7), 1180 - u, 1.3, 1.2, cam);
      const a = Math.pow(Math.sin(Math.PI * clamp(u / 1400)), 0.8) * (0.55 + 0.45 * Math.sin(t * 3 + i));
      c.fillStyle = `rgba(255,150,70,${0.35 * a})`; c.beginPath(); c.arc(X, Y, r * 3.2, 0, TAU); c.fill();
      c.fillStyle = `rgba(255,222,160,${0.9 * a})`; c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill();
    }
    c.restore();
  }
  /** golden dust in the light: small motes and a few soft paper bokeh discs */
  motes(c: C, t: number, cam: Cam) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 34; i++) {
      const big = i < 6, r = big ? 14 + 14 * hash(i, 4, 23) : 1.4 + 2 * hash(i, 4, 23), sp = (big ? 14 : 26) + 22 * hash(i, 1, 23);
      const u = (hash(i, 3, 23) * 1500 + sp * t) % 1500, x0 = hash(i, 2, 23) * 1200 - 60;
      const [X, Y] = warp(x0 - 0.3 * u + 18 * Math.sin(t * 0.7 + i * 2.1), 1500 - u, big ? 1.8 : 1.4, 1.2, cam);
      const a = Math.pow(Math.sin(Math.PI * clamp(u / 1500)), 0.7);
      c.fillStyle = big ? `rgba(255,214,140,${0.10 * a})` : `rgba(255,236,190,${0.55 * a})`; c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill();
    }
    c.restore();
  }

  override postX(f: Frame): PostOverrides {
    const t = f.t;
    let zoom = 1;
    for (const nt of this.nameT) { const d = t - nt; if (d > 0) zoom += 0.006 * Math.pow(0.5, d / 0.1); }
    return { zoom };
  }
}
void INK2; void EMBER; void lerp; void springStep; void punch; void H; void W;
