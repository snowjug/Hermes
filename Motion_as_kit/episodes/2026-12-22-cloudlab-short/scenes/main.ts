// The Cloud Lab Short: ONE paper cloud in seven lights (theme `papercut`, see papercut.ts). The look is made of layers of cut paper with parallax; every beat is
// anchored to a spoken word with take(), so a script edit only needs the anchors to still exist.
//   0.0   the poster: the cloud in all seven lights at once (seven paper strips), the layers fanned apart; they slam together on the first beat
//   0.5   "One cloud.": the strips lift away, the one white-paper cloud is left; "CLOUD LAB · FREE · OPEN SOURCE" for the muted viewer
//   1.4   "Seven lights.": seven paper discs (the light picker) pop in, one tick each
//   2.6   "Watch the shape.": scissors cut a dotted line around the cloud
//   4.3   the seven names, one light each, 3 beats apart: an iris of the new look grows from its sun; a one-line card shows the README's own call, one word
//         changes; the disc of the light lifts
//  14.7   "Same seed, same shape.": the lights collapse into the cloud, the one-line card unfolds into the whole scene({ cloud, lighting, seed }) call
//  16.4   "Only the light changes.": the seven strips drop in one by one: ONE cloud, all seven lights at once, the cut line on top
//  18.3   "That's Cloud Lab": the strips lift away onto a dawn sky, the wordmark drops in with the source, 'real-time' brings the project's own render (a print)
//  23.0   "Eight kinds of cloud.": eight small paper clouds; "No build step.": the scissors cut `npm run build` in two; "Copy one folder, serve it.": the folder
//  28.1   "The catch.": storm light behind two hang tags (WebGL 2 only / the README gives no frame rate)
//  32.8   the subscribe card; the seven strips drop back in for the last second: the plate is the opening poster again (a loop)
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
const REAL_FLIP = ['alpine', 'silver', 'dawn', 'ember', 'storm', 'moon', 'gold'];                 // the framed print: the real renders, cool to warm, resting on gold
const MONO6 = F.mono(600);
const HEADN = F.archivo(75, 900);                                                                  // the narrow headline face of the hang tags (the text fits with room)
const CODE_Y = 1210;
const ROSE_D = '#C8284F';
/** highlight colours that read on bone paper (the baked accents of silver and moon are pale) */
const ACC: Record<string, string> = { silver: '#7FA6D6', moon: '#8E9CF0' };

export default class CloudLabShort extends PaperStage {
  override capPlan = [[2, 2, 3], [2], [2], [2], [2], [1], [2], [1], [2, 2, 2, 2], [3, 3, 2, 1, 3], [2, 2, 3, 3, 2], [2, 2, 2, 3, 1, 3], [3, 4]];
  nameT: number[] = [];
  sameT = 0; cycT0 = 0; cycDt = 0.2; tUnfold = 0; boltT = 0;
  tOut0 = 0; tStripOut = 0; tEnd0 = 0; tKick0 = 0; tKick1 = 0;
  tDiscs0 = 0; tDiscOut = 0; tCut0 = 0; tCutD = 1.4; tCutOut = 0; tCard0 = 0; tCard1 = 0;
  tWm0 = 0; tWm1 = 0; tReal0 = 0; tReal1 = 0; tFam0 = 0; tFam1 = 0;
  tGag0 = 0; tGagCut0 = 0; tGagCut1 = 0; tGag1 = 0; tFold0 = 0; tFold1 = 0;
  tTag1 = 0; tTag2 = 0; tTagOut = 0; tSub0 = 0; tSub1 = 0; tBridge0 = 0;

  beatAfter(t: number) { for (const b of this.ctx.audio.beats) if (b >= t) return b; return t; }
  barAfter(t: number) { for (const b of this.ctx.audio.downbeats) if (b >= t) return b; return t; }
  accent(nm: string) { return ACC[nm] ?? this.A.J.looks[nm]!.accent; }

  build() {
    const J = this.A.J;
    this.take('One cloud', [['h_one', 'one'], ['h_cloud', 'cloud'], ['h_seven', 'seven'], ['h_lights', 'lights'], ['h_watch', 'watch'], ['h_shape', 'shape']]);
    this.take('Same seed', [['r_same', 'same'], ['r_seed', 'seed'], ['r_same2', 'same', 1], ['r_shape', 'shape'], ['r_only', 'only'], ['r_light', 'light'], ['r_changes', 'changes']]);
    this.take("That's Cloud Lab", [['c_cloud', 'cloud'], ['c_lab', 'lab'], ['c_free', 'free'], ['c_real', 'real-time'], ['c_renderer', 'renderer'], ['c_browser', 'browser']]);
    this.take('Eight kinds', [['f_eight', 'eight'], ['f_kinds', 'kinds'], ['f_cloud', 'cloud'], ['f_no', 'no'], ['f_build', 'build'], ['f_step', 'step'], ['f_copy', 'copy'], ['f_folder', 'folder'], ['f_serve', 'serve']]);
    this.take('The catch', [['k_catch', 'catch'], ['k_needs', 'needs'], ['k_webgl', 'webgl'], ['k_readme', 'readme'], ['k_gives', 'gives'], ['k_frame', 'frame'], ['k_rate', 'rate']]);
    this.take('Subscribe for', [['s_sub', 'subscribe'], ['s_day', 'day']]);

    const sun = (nm: string) => J.looks[nm]!.sun_xy!;
    const L9 = this.ls(9), L10 = this.ls(10), L11 = this.ls(11), L12 = this.ls(12);
    this.nameT = ORDER.map((_, i) => this.ls(i + 1));
    this.sameT = this.s('r_same');
    this.cycT0 = this.s('r_only'); this.cycDt = (this.e('r_changes') - 0.3 - this.cycT0) / 7;
    this.tStripOut = L9 - 0.32;

    // the looks of the world behind everything (the strips and the furniture are drawn on top)
    this.steps = [{ t: -1, look: 'neutral', dur: 1, cx: 470, cy: 800 }];
    ORDER.forEach((nm, i) => { const s = sun(nm); this.steps.push({ t: this.nameT[i]! - 0.07, look: nm, dur: 0.9, cx: s[0], cy: s[1] }); });
    this.steps.push({ t: this.sameT - 0.12, look: 'neutral', dur: 0.9, cx: 470, cy: 800, mode: 'shrink' });
    this.steps.push({ t: this.tStripOut - 0.12, look: 'dawn', dur: 0.01, cx: sun('dawn')[0], cy: sun('dawn')[1] });          // switched behind the seven strips
    this.steps.push({ t: L10 - 0.15, look: 'neutral', dur: 0.8, cx: sun('dawn')[0], cy: sun('dawn')[1], mode: 'shrink' });
    this.steps.push({ t: L11 - 0.07, look: 'storm', dur: 0.9, cx: sun('storm')[0], cy: sun('storm')[1] });
    this.steps.push({ t: L12 - 0.25, look: 'neutral', dur: 0.8, cx: sun('storm')[0], cy: sun('storm')[1], mode: 'shrink' });

    this.tOut0 = this.s('h_watch') - 0.30; this.tEnd0 = this.e('s_day') - 0.8;      // the poster stays through "One cloud. Seven lights." and lifts on "Watch the shape."
    this.tKick0 = this.s('h_cloud') + 0.15; this.tKick1 = this.nameT[0]! - 0.2;
    this.tDiscs0 = this.s('h_seven') + 0.03; this.tDiscOut = L9 - 0.3;
    this.tCut0 = this.s('h_watch') - 0.12; this.tCutD = clamp(this.nameT[0]! - 0.3 - this.tCut0, 1.0, 1.7); this.tCutOut = this.tStripOut - 0.1;
    this.tCard0 = this.nameT[0]! + 0.35; this.tCard1 = L9 - 0.45; this.tUnfold = this.sameT - 0.05;
    this.tWm0 = L9 + 0.02; this.tWm1 = L10 - 0.35;
    this.tReal0 = this.s('c_real') - 0.15; this.tReal1 = L10 - 0.3;
    this.tFam0 = this.s('f_eight') + 0.1; this.tFam1 = L11 - 0.25;
    this.tGag0 = this.s('f_no') - 0.12; this.tGagCut0 = this.s('f_build') - 0.05; this.tGagCut1 = this.e('f_build') + 0.12; this.tGag1 = this.s('f_copy') - 0.1;
    this.tFold0 = this.s('f_copy') - 0.15; this.tFold1 = L11 + 0.05;
    this.tTag1 = this.s('k_needs') - 0.3; this.tTag2 = this.s('k_readme') - 0.1; this.tTagOut = this.e('k_rate') + 0.10;
    this.tSub0 = this.s('s_sub') - 0.9; this.tSub1 = this.e('s_day') + 0.1; this.tBridge0 = this.tSub0 + 0.9;
    this.boltT = this.beatAfter(this.nameT[5]! + 0.25);

    // the beat kicks (a short dolly toward the lens: the layers move by different amounts, so the paper pops): the slam, the seven names, the end of the
    // collapse, the strips landing, the wordmark, the print, the tags, the click
    this.kicks = [[this.beatAfter(0.5), 0.012], [this.sameT + 0.78, 0.012], [this.cycT0 - 0.02, 0.008], [this.barAfter(L9), 0.012], [this.barAfter(this.tReal0 + 0.2), 0.010],
      [this.tTag1 + 0.204, 0.010], [this.tTag2 + 0.204, 0.010], [this.s('s_sub'), 0.008]];
    for (const nt of this.nameT) this.kicks.push([nt, 0.012]);
    for (let i = 0; i < 7; i++) { this.kicks.push([this.cycT0 + i * this.cycDt - 0.05 + 0.28, 0.004]); this.kicks.push([this.tEnd0 + i * 0.07 + 0.4, 0.004]); }
  }

  /** which light the picker / the call shows at t: idx 0..6, or -1 for none; t0 = when it switched */
  activeAt(t: number) {
    if (t >= this.nameT[0]! && t < this.sameT) { let i = 0; for (let k = 0; k < 7; k++) if (t >= this.nameT[k]!) i = k; return { idx: i, t0: this.nameT[i]! }; }
    if (t >= this.cycT0 - 0.05 && t < this.tCard1 + 0.45) { const k = Math.min(6, Math.floor((t - this.cycT0 + 0.05) / this.cycDt)); return { idx: k, t0: this.cycT0 + k * this.cycDt - 0.05 }; }
    return { idx: -1, t0: t < this.nameT[0]! ? -10 : t < this.cycT0 ? this.sameT : this.tCard1 + 0.45 };
  }
  idAt(i: number) { return i >= 0 ? ORDER[i]! : '…'; }

  /** how far each of the seven light strips has dropped: all in place at the loop point and through "One cloud. Seven lights." (the poster), lifting away on
   *  "Watch the shape", dropping in one by one on "Only the light changes", lifting away at the reveal, and in again for the last second */
  stripV(t: number) {
    const v: number[] = [];
    for (let i = 0; i < 7; i++) {
      const open = 1 - ease.inOutQuad(clamp((t - this.tOut0 - i * 0.07) / 0.7));
      const ti = this.cycT0 + i * this.cycDt - 0.05;
      const recap = ease.outCubic(clamp((t - ti) / 0.28)) * (1 - ease.inCubic(clamp((t - this.tStripOut - i * 0.04) / 0.3)));
      const end = ease.outCubic(clamp((t - this.tEnd0 - i * 0.07) / 0.4));
      v.push(Math.max(open, recap, end));
    }
    return v;
  }

  // ------------------------------------------------------------------ the world, the seven strips and the cut line
  override draw(c: C, f: Frame) {
    const t = f.t, cam = this.camAt(t);
    this.drawWorld(c, t, cam);
    const v = this.stripV(t);
    if (v.some((x) => x > 0.002)) this.strips(c, t, cam, ORDER, v, this.stripV(t - 1 / 60));
    this.cutLine(c, t, cam);
  }

  cutLine(c: C, t: number, cam: Cam) {
    const D = this.tCutD, p = ease.inOutCubic(clamp((t - this.tCut0) / D));
    if (p <= 0) return;
    let a = t < this.tCut0 + D ? 1 : 0.6;
    const ts = this.s('r_shape');
    if (t >= ts) a = Math.min(1, a + 0.4 * Math.pow(0.5, (t - ts) / 0.4));
    if (t >= this.sameT) a = Math.max(a, Math.min(1, 0.85 * Math.pow(0.5, (t - this.sameT) / 1.4) + 0.5));
    a *= 1 - pr(t, this.tCutOut, this.tCutOut + 0.4, ease.inCubic);
    const act = this.activeAt(t), tint = act.idx >= 0 && t >= this.cycT0 - 0.05 ? this.accent(ORDER[act.idx]!) : BONE;
    const head = this.drawOutline(c, t, cam, p, a, t * 14, tint);
    if (head && p < 1) {
      const open = 0.5 + 0.5 * Math.sin(TAU * 2.5 * t);
      this.scissors(c, head[0], head[1], head[2], open, clamp((t - this.tCut0) / 0.12), 2.0);
      this.snips(c, t, cam);
    }
  }

  /** little paper snips fall from the cut */
  snips(c: C, t: number, cam: Cam) {
    const n = 9, D = this.tCutD;
    for (let b = 0; b < n; b++) {
      const ts = this.tCut0 + 0.15 + (b * (D - 0.3)) / n, age = t - ts;
      if (age < 0 || age > 0.9) continue;
      const [x0, y0] = this.outlineAt(cam, ease.inOutCubic(clamp((ts - this.tCut0) / D)));
      const x = x0 + (hash(b, 1, 31) - 0.5) * 110 * age, y = y0 + (-70 - 60 * hash(b, 2, 31)) * age + 520 * age * age, rot = (hash(b, 3, 31) - 0.5) * 9 * age;
      const s = 7 + 6 * hash(b, 4, 31), a = 1 - clamp((age - 0.45) / 0.45);
      c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = a;
      c.fillStyle = 'rgba(6,10,30,0.30)'; c.beginPath(); c.moveTo(-s + 3, -s + 5); c.lineTo(s + 3, -s * 0.2 + 5); c.lineTo(-s * 0.3 + 3, s + 5); c.closePath(); c.fill();
      c.fillStyle = BONE; c.beginPath(); c.moveTo(-s, -s); c.lineTo(s, -s * 0.2); c.lineTo(-s * 0.3, s); c.closePath(); c.fill();
      c.restore();
    }
  }

  // ------------------------------------------------------------------ on top: picker, kicker, call, wordmark, print, small clouds, gag, folder, tags, card, captions, tag
  override top(c: C, f: Frame) {
    const t = f.t, cam = this.camAt(t);
    // the furniture floats in front of the cloud: it follows the camera a little, so it has depth too
    c.save(); c.translate(-cam.x * 0.6, -cam.y * 0.6);
    this.discs(c, t);
    this.kicker(c, t);
    this.codeCard(c, t);
    this.wordmark(c, t);
    this.real(c, t);
    this.family(c, t);
    this.buildGag(c, t);
    this.folder(c, t);
    this.catchTags(c, t);
    c.restore();
    this.captions(c, t, 1432, SAFE_CX);
    if (t >= this.tSub0) subscribe(c, t, this.tSub0, this.tSub1, { x: SAFE_CX, y: 1148, s: 0.95, dark: true });
    this.bridge(c, t);
    this.illustration(c, t);
  }

  /** the tag that says what the picture is: on for the whole clip, on top of everything; while the framed print of the real render is up, its second line says so */
  illustration(c: C, t: number) {
    const l1 = 'ILLUSTRATION · NOT A RENDER', l2 = "paper cut from Cloud Lab's data", l3 = 'but the framed prints are real renders';
    const w0 = Math.max(measure(l1, MONOB, 34, 1), measure(l2, MONO, 32, 0.5)) + 52, w3 = Math.max(w0, measure(l3, MONO, 32, 0.5) + 52);
    const kp = pr(t, this.tReal0 - 0.05, this.tReal0 + 0.15) * (1 - pr(t, this.tFam1 + 0.35, this.tFam1 + 0.55)), w = lerp(w0, w3, kp);        // from the framed print to the last small print
    this.card(c, 70 + w / 2, 192, w, 98, { r: 10 });
    lab(c, l1, 96, 187, 34, MONOB, INK, { sp: 1 });
    lab(c, l2, 96, 225, 32, MONO, GRAPH, { sp: 0.5, a: 1 - kp });
    if (kp > 0.003) lab(c, l3, 96, 225, 32, MONO, GRAPH, { sp: 0.5, a: kp });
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
      const x = SAFE_CX + (i - 3) * 118, y = 336 - out * 190 - 12 * lift + 1.6 * Math.sin(t * 1.7 + i), r = 41 * (1 + 0.24 * lift) * ob(k);
      c.save(); c.globalAlpha = 1 - out;
      c.fillStyle = `rgba(6,10,30,${0.28 + 0.1 * lift})`; c.beginPath(); c.arc(x + 3 + 2 * lift, y + 7 + 5 * lift, r, 0, TAU); c.fill();
      const g = c.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, lk.sky[0]!); g.addColorStop(0.55, lk.sky[1]!); g.addColorStop(1, lk.sky[2]!);
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      c.strokeStyle = rgb(BONE, on ? 1 : 0.85); c.lineWidth = on ? 6 : 4; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
      if (on) { c.strokeStyle = 'rgba(20,33,61,0.55)'; c.lineWidth = 2.2; c.beginPath(); c.arc(x, y, r - 5.5, 0, TAU); c.stroke(); }      // the active ring stays visible on a bright sky
      if (lk.sun_xy) { c.fillStyle = lk.sun; c.beginPath(); c.arc(x + (lk.sun_xy[0] - 482) * 0.035, y - (700 - lk.sun_xy[1]) * 0.035 + 2, 6.5, 0, TAU); c.fill(); }
      c.restore();
    }
  }

  /** for the viewer who has the sound off: what this is, until the first light */
  kicker(c: C, t: number) {
    if (t > this.tKick1 + 0.4) return;
    const k = 1, out = ease.inCubic(clamp((t - this.tKick1) / 0.3));                              // on from frame 0: the tool's name is in the first frame (the feed's thumbnail)
    const s = 'CLOUD LAB · FREE · OPEN SOURCE', size = 36, w = measure(s, MONOB, size, 1) + 56, y = CODE_Y + 6 + (1 - k) * 60 + out * 40 + 2.2 * Math.sin(t * 1.3);
    c.save(); c.globalAlpha = clamp(k * 3) * (1 - out);
    this.card(c, SAFE_CX, y, w, 78, { r: 12, rot: -0.014 });
    c.translate(SAFE_CX, y); c.rotate(-0.014);
    lab(c, s, 0, 13, size, MONOB, INK, { align: 'center', sp: 1 });
    c.restore();
  }

  /** the README's own call: a one-line card (the one word that changes with the light) that unfolds into the whole scene({ cloud, lighting, seed }) call */
  codeCard(c: C, t: number) {
    const t0 = this.tCard0, t1 = this.tCard1;
    if (t < t0 || t > t1 + 0.4) return;
    const kin = clamp((t - t0) / 0.55), kout = ease.inCubic(clamp((t - t1) / 0.3));
    const u = ease.inOutCubic(clamp((t - this.tUnfold) / 0.5));
    const w = 610, lh = 50 - 4 * u, size = 40, adv = size * 0.6, h = lerp(lh + 44, 5 * lh + 46, u);          // the unfolded card is 4 px a line tighter and 8 px lower: clear of the cloud and the captions
    const cy = CODE_Y - 8 + 2 * u + (1 - ob(kin)) * 130 + 2.6 * Math.sin(t * 1.15);
    const rot = -0.02 + (1 - ob(kin)) * 0.05 + kout * 0.04 + 0.005 * Math.sin(t * 0.9 + 1), sc = 1 - 0.08 * kout;
    const act = this.activeAt(t), A0 = 1 - kout;
    c.save(); c.globalAlpha = A0; c.translate(SAFE_CX, cy); c.rotate(rot); c.scale(sc, sc);
    const ta = 1 - clamp(2 * u - 1);                                                           // the README tab leaves while the whole call is unfolded (it sat on the cut line)
    if (ta > 0.003) {
      c.save(); c.globalAlpha *= ta;
      this.card(c, -w / 2 + 138, -h / 2 - 20, 276, 56, { r: 10, lift: 0.6 });                  // the README tab
      lab(c, 'README call', -w / 2 + 138, -h / 2 - 8, 36, MONOB, INK, { align: 'center', sp: 0.5 });
      c.restore();
    }
    this.card(c, 0, 0, w, h);
    c.save(); rr(c, -w / 2, -h / 2, w, h, 14); c.clip();
    const lx = -w / 2 + 36, base = (row: number) => (row - 2) * lh + 14;
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const seg = (s: string, col: string, px: number, py: number) => { c.font = font(MONO6, size); c.fillStyle = col; c.fillText(s, px, py); };
    const sw = (row: number, k: number, a: number) => { if (k > 0 && a > 0.003) { c.fillStyle = rgb(GOLD, 0.5 * a); rr(c, lx - 14, base(row) - 36, (w - 44) * ease.outCubic(k), 48, 8); c.fill(); } };
    // the other rows fade in once the chip is tall enough for them; highlighter swipes on the constants while "same seed, same shape"
    c.save(); c.globalAlpha = A0 * clamp((u - 0.45) / 0.55);
    const gone = 1 - pr(t, this.cycT0 - 0.1, this.cycT0 + 0.2);
    sw(1, clamp((t - this.s('r_seed') + 0.05) / 0.35), gone); sw(3, clamp((t - this.s('r_seed') - 0.1) / 0.35), gone);
    seg('scene', INK2, lx, base(0)); seg('({', INK, lx + 5 * adv, base(0));
    seg('  cloud: ', GRAPH, lx, base(1)); seg("'cumulus'", INK2, lx + 9 * adv, base(1)); seg(',', INK, lx + 18 * adv, base(1));
    seg('  seed: ', GRAPH, lx, base(3)); seg('18', ROSE_D, lx + 8 * adv, base(3));
    seg('})', INK, lx, base(4));
    c.restore();
    // the lighting line: the one word that changes
    seg('  lighting: ', GRAPH, lx, base(2));
    const vx = lx + 12 * adv, id = this.idAt(act.idx), prevId = this.idAt(act.idx >= 0 ? act.idx - 1 : 6);
    const kf = ease.outCubic(clamp((t - act.t0) / (t >= this.cycT0 - 0.05 ? 0.13 : 0.2)));      // faster roll while the strips run through the seven
    const wNew = (id.length + 2) * adv + 22, wOld = (prevId.length + 2) * adv + 22, wc = lerp(wOld, wNew, kf);
    c.save(); c.beginPath(); c.rect(vx - 14, base(2) - 40, wc + 48, 60); c.clip();
    c.fillStyle = act.idx >= 0 ? rgb(this.accent(id), 0.9 * A0) : `rgba(157,180,224,${0.35 * A0})`; rr(c, vx - 10, base(2) - 33, wc, 46, 10); c.fill();
    c.globalAlpha = A0 * (1 - kf); seg(`'${prevId}'`, INK, vx, base(2) - 38 * kf);
    c.globalAlpha = A0 * kf; seg(act.idx >= 0 ? `'${id}'` : `'…'`, INK, vx, base(2) + 38 * (1 - kf));
    c.restore();
    seg(',', INK, vx + wc - 8, base(2));
    c.restore();
    c.restore();
  }

  /** CLOUD LAB cut from paper, letter by letter; under it the source and the credit */
  wordmark(c: C, t: number) {
    if (t < this.tWm0 - 0.05 || t > this.tWm1 + 0.8) return;
    const s = 'CLOUD LAB', size = 124, y0 = 380, tot = measure(s, HEADW, size, 4);
    let x = SAFE_CX - tot / 2;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i]!, wch = measure(ch, HEADW, size, 4), cxl = x + wch / 2; x += wch;
      if (ch === ' ') continue;
      const ti = this.tWm0 + i * 0.03, k = clamp((t - ti) / 0.5), out = ease.inCubic(clamp((t - this.tWm1 - i * 0.03) / 0.35));
      if (k <= 0 || out >= 1) continue;
      const fall = (1 - ob(k)) * -90 - out * 110 + 4.5 * Math.sin((TAU * t) / 1.7 + i * 0.6) * clamp((t - ti - 0.5) / 0.4);
      const rot = (hash(i, 3) - 0.5) * 0.4 * (1 - ob(k)) + out * (hash(i, 5) - 0.5) * 0.6 + 0.012 * Math.sin((TAU * t) / 2.3 + i);
      this.cut(c, ch, cxl, y0 + fall, size, HEADW, i >= 6 ? GOLD : BONE, { a: clamp(k * 6) * (1 - out), rot, sc: 1 + 0.22 * (1 - ob(k)) });
    }
    const t2 = this.e('c_lab') + 0.02, k2 = pr(t, t2, t2 + 0.3), o2 = 1 - pr(t, this.tWm1, this.tWm1 + 0.3);
    if (k2 > 0.003 && o2 > 0.003) {
      const src = 'github.com/lovisdotio/cloud-lab', by = 'by Lovis Odin · MIT licence';
      const w = measure(src, MONOB, 36, 0.5) + 64, yy = 466 + (1 - ob(k2)) * 26;
      this.card(c, SAFE_CX, yy, w, 110, { a: k2 * o2, r: 14, rot: 0.008 });
      c.save(); c.globalAlpha = k2 * o2;
      lab(c, src, SAFE_CX, yy - 6, 36, MONOB, INK, { align: 'center', sp: 0.5 });
      lab(c, by, SAFE_CX, yy + 36, 32, MONO, GRAPH, { align: 'center', sp: 0.5 });
      c.restore();
    }
  }

  /** "real-time": a paper print of the project's own renders of the same seed (made offline with its engine), tilted over the cloud; it flips through the
   *  seven real lights, cool to warm, and comes to rest on gold */
  real(c: C, t: number) {
    const R = this.A.real;
    if (!R['alpine'] || t < this.tReal0 || t > this.tReal1 + 0.5) return;
    const age = t - this.tReal0, k = ob(clamp(age / 0.5)), out = ease.inCubic(clamp((t - this.tReal1) / 0.35));
    const w = 808, h = 590, y = 905 + (1 - k) * 300 + out * 90 + 3 * Math.sin(t * 1.2), rot = -0.03 + (1 - k) * 0.12 + 0.004 * Math.sin(t * 0.8), sc = 1 - 0.06 * out;
    c.save(); c.globalAlpha = clamp(k * 8) * (1 - out); c.translate(SAFE_CX, y); c.rotate(rot); c.scale(sc, sc);
    this.card(c, 0, 0, w, h, { r: 8, lift: 1.3 });
    const pw = 760, ph = 428, px = -pw / 2, py = -h / 2 + 24, kb = 1 + 0.05 * clamp(age / 2.4);
    c.save(); rr(c, px, py, pw, ph, 4); c.clip();
    const j = age < 0.7 ? 0 : Math.min(6, 1 + Math.floor((age - 0.7) / 0.2)), b = j > 0 ? clamp((age - (0.7 + 0.2 * (j - 1))) / 0.06) : 1, ga = c.globalAlpha;
    for (const [nm, a] of [[REAL_FLIP[Math.max(0, j - 1)]!, 1], [REAL_FLIP[j]!, b]] as const) {
      const img = R[nm]; if (!img || a <= 0) continue;
      c.globalAlpha = ga * a;
      c.drawImage(img, px - (pw * (kb - 1)) / 2, py - (ph * (kb - 1)) / 2, pw * kb, ph * kb);
    }
    c.globalAlpha = ga;
    c.fillStyle = `rgba(255,255,255,${0.85 * (1 - ease.outCubic(clamp((age - 0.15) / 0.55)))})`; c.fillRect(px, py, pw, ph);              // the print develops
    c.restore();
    c.strokeStyle = 'rgba(20,33,61,0.25)'; c.lineWidth = 2; rr(c, px, py, pw, ph, 4); c.stroke();
    lab(c, 'REAL RENDERS · OFFLINE STILLS', 0, py + ph + 56, 36, MONOB, INK, { align: 'center', sp: 0.5 });
    lab(c, 'rendered with Cloud Lab · MIT', 0, py + ph + 100, 32, MONO, GRAPH, { align: 'center', sp: 0.5 });
    for (const sx of [-1, 1]) {                                                                                                          // two pieces of tape
      c.save(); c.translate(sx * (w / 2 - 70), -h / 2 + 2); c.rotate(sx * 0.6);
      c.fillStyle = 'rgba(247,225,160,0.78)'; c.fillRect(-52, -16, 104, 32); c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.5; c.strokeRect(-52, -16, 104, 32);
      c.restore();
    }
    c.restore();
  }

  /** "Eight kinds of cloud": eight small framed prints of the project's own renders of its eight cloud families (seed 18), dealt like cards (the paper-cut
   *  minis from the density volumes stay as the fallback of a missing print) */
  family(c: C, t: number) {
    const A = this.A;
    if (t < this.tFam0 - 0.05 || t > this.tFam1 + 0.8) return;
    for (let i = 0; i < 8; i++) {
      const im = A.famReal[i], b = A.fam[i]; if (!im && !b) continue;
      const k = clamp((t - (this.tFam0 + i * 0.105)) / 0.4), out = ease.inCubic(clamp((t - this.tFam1 - i * 0.04) / 0.3));
      if (k <= 0 || out >= 1) continue;
      const col = i % 4, row = (i / 4) | 0, x1 = SAFE_CX + (col - 1.5) * 214, y1 = 340 + row * 144, s = (0.62 + 0.38 * ob(k)) * (1 - 0.3 * out);
      // dealt like cards: each flies in from the upper right, turning, and lands with a little overshoot
      const f = ob(k), x = x1 + (1 - f) * 420, y = y1 - (1 - f) * 300;
      const rot = Math.sin(t * 1.3 + i * 1.7) * 0.012 + (1 - ease.outCubic(k)) * (0.9 + 0.1 * hash(i, 9));
      c.save(); c.globalAlpha = clamp(k * 5) * (1 - out); c.translate(x, y); c.rotate(rot); c.scale(s, s);
      if (im) {
        const w = 198, h = 120, iw = 184, ih = 103;
        this.card(c, 0, 0, w, h, { r: 5, lift: 0.5 });
        c.save(); rr(c, -iw / 2, -h / 2 + 7, iw, ih, 3); c.clip(); c.drawImage(im, -iw / 2, -h / 2 + 7, iw, ih); c.restore();
      } else c.drawImage(b!, -b!.width / 2, -b!.height / 2, b!.width, b!.height);
      c.restore();
    }
  }

  /** "No build step.": the hook's scissors come back and cut the build command off */
  buildGag(c: C, t: number) {
    if (t < this.tGag0 || t > this.tGag1 + 0.8) return;
    const k = ob(clamp((t - this.tGag0) / 0.35)), pc = ease.inOutCubic(clamp((t - this.tGagCut0) / (this.tGagCut1 - this.tGagCut0)));
    const fall = clamp((t - this.tGagCut1) / 0.42), w = 480, h = 104, cx = SAFE_CX, cy = CODE_Y + 6, xc = 54;       // the cut runs between "run" and "build"
    const draw = (right: boolean) => {
      const f = ease.inCubic(clamp(fall * (right ? 1.2 : 1.1) - (right ? 0 : 0.1)));
      c.save();
      c.translate(cx + (right ? 70 : -40) * f, cy + (right ? 520 : 440) * f * f); c.rotate((right ? 0.55 : -0.25) * f);
      c.globalAlpha = (1 - clamp((f - 0.55) / 0.45)) * clamp(k * 4);
      c.beginPath(); if (right) c.rect(xc, -h, w, h * 2); else c.rect(-w, -h, w + xc, h * 2); c.clip();
      this.card(c, 0, 0, w, h * (0.7 + 0.3 * ob(k)), { r: 12 });
      lab(c, '$ npm run build', 0, 15, 44, MONOB, INK, { align: 'center', sp: 0 });
      c.restore();
    };
    draw(false); draw(true);
    if (pc > 0 && pc < 1) {                                                                                      // the scissors cut down through the card
      const y = lerp(cy - 150, cy + 60, pc), open = 0.5 + 0.5 * Math.sin(TAU * 5 * t);
      c.save(); c.strokeStyle = rgb(BONE, 0.9); c.lineWidth = 3.5; c.setLineDash([12, 9]); c.beginPath(); c.moveTo(cx + xc, cy - 150); c.lineTo(cx + xc, y); c.stroke(); c.restore();
      this.scissors(c, cx + xc, y, Math.PI / 2, open, 1, 1.15);
    }
  }

  /** the engine/ folder, copied; a tag says it is served over HTTP */
  folder(c: C, t: number) {
    if (t < this.tFold0 || t > this.tFold1 + 0.4) return;
    const k = clamp((t - this.tFold0) / 0.5), out = ease.inCubic(clamp((t - this.tFold1) / 0.3));
    const kc = ease.outBack(clamp((t - this.s('f_copy')) / 0.5));
    const x = SAFE_CX - 70 * kc, y = CODE_Y - 4 + (1 - ob(k)) * 190 + 3 * Math.sin(t * 1.3), a = 1 - out, sc = 1 - 0.1 * out;
    const drawFolder = (ox: number, oy: number, tint: number, label: boolean) => {
      c.save(); c.translate(x + ox, y + oy); c.scale(sc, sc); c.globalAlpha = a;
      const w = 340, h = 230, col = (s: string) => mix(s, '#8A6A2E', tint);
      c.fillStyle = 'rgba(6,10,30,0.26)'; rr(c, -w / 2 + 6, -h / 2 + 12, w, h, 18); c.fill();
      c.fillStyle = col('#E7B866'); rr(c, -w / 2, -h / 2, w, h, 18); c.fill();
      c.fillStyle = col('#E7B866'); rr(c, -w / 2, -h / 2 - 30, 128, 44, [14, 14, 0, 0]); c.fill();
      c.fillStyle = col('#F4D08C'); rr(c, -w / 2, -h / 2 + 34, w, h - 34, 16); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2; rr(c, -w / 2 + 1, -h / 2 + 35, w - 2, h - 36, 15); c.stroke();
      if (label) { c.fillStyle = BONE; rr(c, -112, -4, 224, 66, 10); c.fill(); lab(c, 'engine/', 0, 40, 40, MONOB, INK, { align: 'center', sp: 0.5 }); }
      c.restore();
    };
    if (kc > 0) drawFolder(150 * kc, 20 * kc, 0.25, false);                                  // the copy slides out from behind
    drawFolder(0, 0, 0, true);
    const ks = ob(clamp((t - this.s('f_folder')) / 0.3));
    if (ks > 0.003) {
      const tx = SAFE_CX + 160, ty = CODE_Y - 110 + (1 - ks) * 30, s = 'SERVE OVER HTTP', w = measure(s, MONOB, 36, 0.5) + 60;
      this.card(c, tx, ty, w, 66, { rot: 0.07, fill: ICE, a: clamp(ks * 3) * a, r: 12 });
      c.save(); c.globalAlpha = clamp(ks * 3) * a; c.translate(tx, ty); c.rotate(0.07); lab(c, s, 0, 12, 36, MONOB, INK, { align: 'center', sp: 0.5 }); c.restore();
    }
  }

  /** two hang tags swing in for the catch */
  catchTags(c: C, t: number) {
    const tag = (t0: number, ax: number, label: string, big: string, ph: number, dy = 0) => {
      const age = t - t0; if (age < 0) return;
      const out = ease.inCubic(clamp((t - this.tTagOut) / 0.4)); if (out >= 1) return;
      const drop = ob(clamp(age / 0.55)), w = 372, h = 200, L = 322 + dy;                 // hung well below the ILLUSTRATION tag; the second one lower, so the pair reads as a mobile
      const ang = 0.11 * Math.exp(-age * 0.7) * Math.cos(TAU * 0.95 * age + ph) * clamp(age / 0.2);
      c.save(); c.translate(ax, -10 - (1 - drop) * 300 - out * 520); c.rotate(ang);
      c.strokeStyle = rgb(BONE, 0.9); c.lineWidth = 3.5; c.beginPath(); c.moveTo(0, -90); c.lineTo(0, L + 24); c.stroke();
      this.card(c, 0, L + h / 2, w, h, { r: 16 });
      c.fillStyle = ROSE_D; rr(c, -w / 2, L, w, 16, [16, 16, 0, 0]); c.fill();
      c.fillStyle = INK2; c.beginPath(); c.arc(0, L + 34, 10, 0, TAU); c.fill();
      lab(c, label, 0, L + 94, 34, MONOB, INK, { align: 'center', sp: 0.5 });
      c.font = font(HEADN, 46); c.textAlign = 'center'; c.fillStyle = INK; c.fillText(big, 0, L + 156);
      c.restore();
    };
    tag(this.tTag1, SAFE_CX - 212, 'THE CATCH', 'NEEDS WEBGL 2', 0);
    tag(this.tTag2, SAFE_CX + 212, 'THE README GIVES', 'NO FRAME RATE', 1.3, 30);
  }

  /** the pointer to the full video: no voice, a paper tag under the subscribe card */
  bridge(c: C, t: number) {
    if (t < this.tBridge0 || t > this.tSub1 + 0.4) return;
    const k = ob(clamp((t - this.tBridge0) / 0.4)), out = ease.inCubic(clamp((t - this.tSub1) / 0.3));
    const s = 'FULL BREAKDOWN · ON THE CHANNEL', size = 36, w = measure(s, MONOB, size, 1) + 52, y = 1300 + (1 - k) * 40 + out * 60;
    c.save(); c.globalAlpha = clamp(k * 3) * (1 - out);
    this.card(c, SAFE_CX, y, w, 70, { r: 12, rot: 0.012 });
    c.translate(SAFE_CX, y); c.rotate(0.012);
    lab(c, s, 0, 13, size, MONOB, INK, { align: 'center', sp: 1 });
    c.restore();
  }

  // ------------------------------------------------------------------ small things that belong to one look
  override accentsBack(c: C, nm: string, t: number, cam: Cam) {
    if (nm === 'moon') this.stars(c, t, cam);
    else if (nm === 'storm') this.bolt(c, t, cam);
    else if (nm === 'alpine') this.cirrus(c, t, cam);
  }
  override accentsFront(c: C, nm: string, t: number, cam: Cam) {
    if (nm === 'storm') { this.rain(c, t); this.flash(c, t); }
    else if (nm === 'ember') this.embers(c, t, cam);
    else if (nm === 'gold') this.motes(c, t, cam);
    else if (nm === 'alpine') this.flare(c, t, cam);
  }
  /** paper cirrus beside the alpine sun: soft strips of white paper with a faint shadow, clear of the tag and the disc row */
  cirrus(c: C, t: number, cam: Cam) {
    c.save(); c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const y = 420 + i * 58 + 20 * hash(i, 1, 41), len = 260 + 220 * hash(i, 2, 41), x0 = -80 + 1000 * hash(i, 3, 41) + 8 * Math.sin(t * 0.25 + i);
      const [X, Y] = warp(x0, y, 0.12, 0.2, cam), bend = 18 + 16 * hash(i, 6, 41), lw = 7 + 6 * hash(i, 5, 41), a = 0.30 + 0.15 * hash(i, 4, 41);
      for (const [dy, col, al] of [[5, 'rgb(6,10,30)', 0.10], [0, '#FFFFFF', a]] as const) {
        c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = lw;
        c.beginPath(); c.moveTo(X, Y + dy); c.quadraticCurveTo(X + len * 0.5, Y + dy - bend, X + len, Y + dy + 6); c.stroke();
      }
    }
    c.restore();
  }
  /** a chain of translucent paper discs from the sun through the frame: the lens flare of a bright alpine sun */
  flare(c: C, t: number, cam: Cam) {
    const sun = this.A.J.looks['alpine']!.sun_xy; if (!sun) return;
    const [sx, sy] = warp(sun[0], sun[1] + 3 * Math.sin(t * 1.7), 0.2, 0.2, cam);
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const [f, r, a] of [[0.35, 34, 0.14], [0.62, 70, 0.10], [0.9, 120, 0.08]] as const) {
      const x = sx + (540 - sx) * f, y = sy + (960 - sy) * f;
      c.fillStyle = `rgba(190,225,255,${a})`; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      c.strokeStyle = `rgba(220,240,255,${a * 1.4})`; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    }
    c.restore();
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
  /** a cut-paper lightning bolt, behind the cloud, on the beat of "light" in "Storm light" */
  bolt(c: C, t: number, cam: Cam) {
    const age = t - this.boltT;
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
    const age = t - this.boltT;
    if (age < 0 || age > 0.4) return;
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(190,215,255,${0.16 * Math.exp(-age / 0.07)})`; c.fillRect(0, 0, W, H); c.restore();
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
    for (const [kt, ks] of this.kicks) { const d = t - kt; if (d > 0) zoom += ks * 0.4 * Math.pow(0.5, d / 0.12); }          // the rest of each kick is a dolly (papercut.ts camAt)
    const df = t - (this.sameT + 0.78), flash = df > 0 ? 0.045 * Math.exp(-df / 0.04) : 0;             // the lights are out: one soft white tick
    return { zoom, flash };
  }
}
void INK2; void EMBER; void lerp; void springStep; void punch; void H; void W; void ASH;
