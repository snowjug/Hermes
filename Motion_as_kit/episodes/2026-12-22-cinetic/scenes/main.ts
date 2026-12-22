// The Cinetic video: an ink print that changes colour when one word of code changes, then the skill explained on the same print stock.
// Everything recreated (the Jump example, the screens, the numbers cards) is tagged ILLUSTRATION on screen.
//   0  hook: cobalt ink, the code line, "Coral" typed, a wave of new ink (the project's Jump example, redrawn)
//   1  CINETIC: a free motion design skill for coding agents          2  GitHub card: MIT, stars, #2 trending (22 Dec)
//   3  install command, the README's translator brief, three films     4  script / animate / music / export check
//   5  film + code, three inks side by side (the second wow)           6  the director's questions, one demo each
//   7  the pace script: where little changes                            8  eight effects, rehearsal, listening room
//   9  the catch   10  its own tests (7 of 23, 3x time)   11  sound sources, check licences   12  outro + subscribe
import * as THREE from 'three';
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { clamp, ease, lerp, hash, noise1, TAU } from '@engine/util';
import { measure, font } from '@engine/type';
import { Stage } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { pr, ob, win, rr, rgb, thousands, pointer, star, check } from '@kit/_ui';
import { buildSplash, splashCanvas, blobPath, InkMesh, Droplets, INK_MID, type InkName, type Splash } from '@ep/ink';
import * as D from '@ep/draw';
import { PAPER, INK, INK2, GREY, SOFT, CARD, COBALT, CORAL, LAGOON, TANGERINE, VIOLET, PINK, YELLOW, HEAD, WIDE, BODY, LIGHT, MONO, MONOB, HAND } from '@ep/draw';

type C = CanvasRenderingContext2D;
const CAM_D = 540 / Math.tan((15 * Math.PI) / 180);
const CAP_Y = 1012;

export default class CineticVideo extends Stage {
  cam = new THREE.PerspectiveCamera(30, W / H, 10, 14000);
  world = new THREE.Scene();
  splash!: Splash;
  hero!: InkMesh;
  drops!: Droplets;
  drops2!: Droplets;
  art!: Record<InkName, HTMLCanvasElement>;
  paperTex!: THREE.CanvasTexture;
  nightTex!: THREE.CanvasTexture;
  caps!: CapChunk[];
  S: number[] = [];

  // two lines must never share a word key: the later take() would silently overwrite the earlier one (motion critic M1)
  override take(q: string, specs: (string | [string, string, number?])[], nthLine = 0) {
    for (const s of specs) { const k = typeof s === 'string' ? s : s[0]; if (this.w[k]) throw new Error(`word key taken twice: ${k}`); }
    return super.take(q, specs, nthLine);
  }

  build() {
    this.take('Change one word', [['change0', 'change'], 'one', 'word', 'blue', 'ink', 'turns', 'red']);
    this.take("It's a demo", ['demo', 'cinetic', ['free1', 'free'], 'motion', 'design', ['skill1', 'skill'], 'coding', 'agents']);
    this.take('MIT licensed', ['mit', 'licensed', 'stars', 'number', ['two', '2'], 'github', 'trending', 'december']);
    this.take('Add it with', ['add', 'command', 'give', 'brief', 'launch', ['film3', 'film'], 'feature', ['demo3', 'demo'], 'explainer']);
    this.take('The project says', ['project', 'studio', 'helps', 'write', 'script', 'animate', 'art', ['cut4', 'cut'], 'music', 'check', 'export']);
    this.take('You get the film', [['film5', 'film'], ['code5', 'code'], 'change', 'new', 'away', 'cobalt', 'coral', 'lagoon']);
    this.take('The README frames', ['readme', 'creative', 'decisions', 'move', 'first', 'shot', 'another', 'where', 'edit', 'slow', 'down']);
    this.take('For that one', [['script7', 'script'], 'flags', 'stretches', 'rough', ['cut7', 'cut'], 'little', 'changes', 'call', 'stays', 'you']);
    this.take('There are also', ['eight', 'compositing', 'effects', 'timed', 'rehearsal', 'listening', 'room']);
    this.take('The catch', ['catch', 'skill', 'app', 'agent', 'work', 'tools', 'python', 'ffmpeg']);
    this.take('Its own tests', ['own', 'tests', 'earlier', 'versions', 'mixed', 'blind', 'judge', 'baseline', ['seven', '7'], ['n23', '23'], 'triple', ['time10', 'time'], 'tokens']);
    this.take('And the sound list', ['sound', 'list', 'sources', 'recordings', ['check11', 'check'], 'licence']);
    this.take('Free, MIT', ['free', ['mit12', 'mit'], 'keep', ['code12', 'code'], 'subscribe', 'tool', 'day']);

    const end = this.ctx.end;
    // section 6 (i = 5) starts late, so the third ink card stays long enough to be read
    this.S = [0, ...Array.from({ length: 12 }, (_, i) => this.ls(i + 1) - (i === 5 ? -0.35 : i === 8 ? 0.25 : 0.2)), end];

    this.splash = buildSplash({ w: 1800, h: 1000, seed: 7, rx: 430, ry: 228, fingers: 36, drops: 170 });
    this.hero = new InkMesh(this.splash, 'cobalt', 'coral');
    this.drops = new Droplets(150, 11);
    this.drops2 = new Droplets(170, 23);
    this.world.add(this.hero.mesh, this.drops.mesh, this.drops2.mesh);
    this.art = { cobalt: splashCanvas(this.splash, 'cobalt', 900), coral: splashCanvas(this.splash, 'coral', 900), lagoon: splashCanvas(this.splash, 'lagoon', 900) };

    const tex = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
    this.paperTex = tex(D.paperCanvas(W, H, PAPER));
    this.nightTex = tex(D.paperCanvas(W, H, INK, true));

    this.caps = makeChunks(this.ctx.lyrics.lines, end, {
      fam: D.HEAD, size: 56, maxW: 1500, maxWords: 4, hold: 0.45,
      plan: this.capPlan(),
    });
  }

  capPlan(): number[][] {
    return [[4, 3, 2], [3, 2, 3, 2, 3], [2, 3, 3, 3, 3], [5, 6, 3, 3, 2], [3, 3, 3, 3, 3, 4], [4, 3, 3, 4, 4, 1, 1, 1], [3, 2, 2, 4, 3, 3, 3, 3], [3, 4, 4, 3, 2, 4],
      [3, 3, 4, 4, 3], [2, 3, 3, 5, 3, 2, 2], [3, 3, 2, 5, 2, 3, 3, 2, 3, 4], [4, 2, 2, 4], [2, 3, 2, 2, 3, 2]];
  }

  /** which section is on screen */
  sec(t: number) { let i = 0; while (i < 12 && t >= this.S[i + 1]!) i++; return i; }
  dark(t: number) { const i = this.sec(t); return i === 9 || i === 10; }

  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    this.ctx.comp.draw(this.ctx.renderer, this.dark(f.t) ? this.nightTex : this.paperTex, out, { mode: 'replace' });
  }

  // ------------------------------------------------------------------ 3D: the ink
  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, i = this.sec(t);
    this.hero.set(0, 0, 0); this.drops.set(-1); this.drops2.set(-1);
    let cx = 0, cy = 0, cz = CAM_D;
    if (i === 0) {
      const tt = this.s('turns', -0.05), tr = this.s('red');
      const grow = lerp(0.66, 1.16, ease.outCubic(clamp(t / 1.5)));
      const wv = t < tt ? 0 : 0.66 * ease.inOutCubic(clamp((t - tt) / 0.72)) + Math.max(0, t - tt - 0.72) * 0.6;
      this.hero.inks('cobalt', 'coral');
      this.hero.set(grow, wv);
      const s = 1.03 + 0.04 * ease.outQuad(clamp(t / this.S[1]!)) + 0.035 * (t > tr ? Math.exp(-(t - tr) / 0.18) : 0);
      this.hero.mesh.position.set(0, 40, 0); this.hero.mesh.scale.setScalar(s);
      this.drops.inks('cobalt'); this.drops.set(t + 0.3, 1 - pr(t, tr - 0.1, tr + 0.3), 0, 40);
      this.drops2.inks('coral'); this.drops2.set(t - tr + 0.04, 1, 0, 40);
      cz = CAM_D * (1.03 - 0.06 * ease.inOutQuad(clamp(t / this.S[1]!)));
      cx = 26 * Math.sin(t * 0.7);
    } else if (i === 1) {
      const k = ease.inOutCubic(clamp((t - this.S[1]!) / 0.45));
      const sk = this.s('skill1', -0.05);
      this.hero.inks('coral', 'lagoon');
      this.hero.set(1.16, t < sk ? 0 : 0.66 * ease.inOutCubic(clamp((t - sk) / 0.65)) + Math.max(0, t - sk - 0.65) * 0.6);
      this.hero.mesh.position.set(lerp(0, 610, k), lerp(40, 40, k) + 6 * Math.sin(t * 1.3), 0);
      this.hero.mesh.scale.setScalar(lerp(1.07, 0.55, k) * (1 + 0.03 * Math.exp(-Math.max(0, t - sk) / 0.2) * (t > sk ? 1 : 0)));
      this.drops2.inks('lagoon'); this.drops2.set(t - sk, 0.95, 610, 40);
      cx = 18 * Math.sin(t * 0.9);
    } else if (i === 12) {
      const marks: [number, InkName, InkName][] = [[this.s('free', -0.05), 'cobalt', 'coral'], [this.s('mit12', -0.05), 'coral', 'lagoon'], [this.s('code12', -0.05), 'lagoon', 'cobalt'], [this.s('day', -0.05), 'cobalt', 'coral']];
      let a: InkName = 'cobalt', b: InkName = 'cobalt', wv = 0, mt = marks[0]![0];
      for (const [m, from, to] of marks) if (t >= m) { a = from; b = to; wv = 0.7 * ease.inOutCubic(clamp((t - m) / 0.55)) + Math.max(0, t - m - 0.55) * 0.6; mt = m; }
      this.hero.inks(a, b);
      this.hero.set(lerp(0.3, 1.16, ease.outCubic(clamp((t - this.S[12]!) / 0.9))), wv);
      const s = 0.92 + 0.02 * Math.sin(t * 1.4);
      this.hero.mesh.position.set(0, 30, 0); this.hero.mesh.scale.setScalar(s);
      this.drops.inks(b); this.drops.set(t - mt, 0.9, 0, 30);
      cz = CAM_D * (1.02 - 0.03 * clamp((t - this.S[12]!) / 5));
    }
    this.cam.position.set(cx, cy, cz); this.cam.lookAt(cx * 0.6, cy, 0);
    this.cam.updateMatrixWorld();
    this.render3d(this.world, this.cam, out);
  }

  /** screen position of a world point (to pin 2D type to the 3D ink) */
  proj(x: number, y: number, z = 0): [number, number] {
    const v = new THREE.Vector3(x, y, z).project(this.cam);
    return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H];
  }

  // ------------------------------------------------------------------ 2D
  override draw(c: C, f: Frame) {
    const t = f.t, i = this.sec(t);
    const fn = [this.s0, this.s1, this.s2, this.s3, this.s4, this.s5, this.s6, this.s7, this.s8, this.s9, this.s10, this.s11, this.s12][i]!;
    fn.call(this, c, t);
  }

  /** the demo's word on the splash */
  word(c: C, s: string, x: number, y: number, size: number, a = 1, sq = 1) {
    c.save(); c.translate(x, y); c.scale(2 - sq, sq); c.globalAlpha *= a;
    c.font = font(HEAD, size); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#FFFFFF';
    c.fillText(s, 0, 0);
    c.restore();
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }

  brand(c: C, t: number) {
    const w = D.pill(c, 'cinetic · launch videos with Claude Code', 398, 62, 30, { fill: INK, col: PAPER, fam: HEAD });
    c.fillStyle = TANGERINE; c.beginPath(); c.arc(398 + w / 2 + 20, 62, 8 + 2 * Math.max(0, Math.sin(t * 5)), 0, TAU); c.fill();
  }

  // 0: the hook
  s0(c: C, t: number) {
    const tw = this.s('word'), tb = this.s('blue'), tt = this.s('turns'), tr = this.s('red');
    this.brand(c, t);
    D.illustrationTag(c, "ILLUSTRATION · Cinetic's Jump example, redrawn", 1888, 70, false, 1, PAPER);
    // headline, dropped in before frame 0 so the first frame reads whole
    const size = 126, y = 200;
    const a = 'CHANGE ONE ', b = 'WORD.';
    const wa = measure(a, WIDE, size), wb = measure(b, WIDE, size), x0 = (W - wa - wb) / 2;
    // the headline and the code chip leave just before the cut instead of vanishing in one frame
    const ex = pr(t, this.S[1]! - 0.16, this.S[1]!, ease.inCubic);
    c.save(); c.translate(0, -150 * ex); c.globalAlpha *= 1 - ex;
    D.dropWord(c, a, x0, y, size, WIDE, INK, t, -0.9, 0.02);
    D.dropWord(c, b, x0 + wa, y, size, WIDE, t >= tw - 0.05 ? CORAL : INK, t, -0.5, 0.05, { from: 90 });
    D.stroke(c, x0 + wa + 6, y + 28, x0 + wa + wb - 20, pr(t, tw - 0.05, tw + 0.25, ease.outQuad), t < tr ? COBALT : CORAL, 16);
    c.restore();
    // "jump" on the ink
    const [jx, jy] = this.proj(0, 40);
    const bounce = 1 - 0.12 * Math.max(0, Math.sin(clamp((t - tr) / 0.25) * Math.PI)) * (t > tr ? 1 : 0);
    this.word(c, 'jump', jx, jy + 8 + Math.sin(t * 2.6) * 3, 190 + 14 * (t > tr ? Math.exp(-(t - tr) / 0.12) : 0), 1, bounce);
    // shock ring when the new ink lands
    if (t > tt - 0.02) {
      const u = (t - tt) / 0.6;
      if (u < 1) { c.strokeStyle = rgb(CORAL, 0.85 * (1 - u)); c.lineWidth = 26 * (1 - u) + 2; c.beginPath(); c.ellipse(jx, jy, 120 + 900 * ease.outCubic(u), 70 + 520 * ease.outCubic(u), 0, 0, TAU); c.stroke(); }
    }
    // the code chip
    const cw = 720, ch = 118, cx = (W - cw) / 2, cy = 822;
    c.save(); c.translate(0, 220 * ex); c.globalAlpha *= 1 - ex;
    D.card(c, cx + 24, cy - 40, 150, 60, { fill: INK, r: 14, shade: 0 });
    D.text(c, 'ink.py', cx + 99, cy - 9, 26, MONOB, PAPER, { align: 'center' });
    D.card(c, cx, cy, cw, ch, { r: 22 });
    const typed = 'Coral', del = pr(t, tb - 0.1, tb + 0.12, ease.linear), add = pr(t, tb + 0.14, tb + 0.14 + 0.32, ease.linear);
    const old = 'Cobalt'.slice(0, Math.round(6 * (1 - del)));
    const val = del < 1 ? old : typed.slice(0, Math.round(typed.length * add));
    const col = del < 1 ? COBALT : CORAL;
    const tokens: [string, string][] = [['ink', INK], [' = ', GREY], ['"' + val + '"', col]];
    const tx = cx + 112, ty = cy + 78;
    c.font = font(MONOB, 60);
    const pre = c.measureText('ink = "').width, vw = c.measureText(val || ' ').width;
    const sel = pr(t, tw, tw + 0.2, ease.outQuad) * (1 - pr(t, tb - 0.1, tb - 0.02));
    if (sel > 0) { rr(c, tx + pre - 6, cy + 24, c.measureText('Cobalt').width * sel + 12, 72, 8); c.fillStyle = rgb(COBALT, 0.2); c.fill(); }
    const lw = D.code(c, tokens, tx, ty, 60, 1e9, MONOB);
    if (t >= tb - 0.1 && t < tb + 0.9) D.caret(c, tx + pre + vw, ty, 60, INK, true);
    else D.caret(c, tx + lw, ty, 60, GREY, Math.floor(t * 2.4) % 2 === 0);
    c.restore();
    // the pointer that picks the word
    const pk = pr(t, 0.05, tw - 0.02, ease.inOutCubic), leave = pr(t, tb + 0.25, tb + 0.7, ease.inCubic);
    if (leave < 1) pointer(c, lerp(1640, tx + pre + 120, pk) + leave * 260, lerp(940, cy + 55, pk) + leave * 90, 1.25, '#FFFFFF', INK, t > tw && t < tw + 0.14 ? 1 : 0);
  }

  // 1: the name
  s1(c: C, t: number) {
    const u = t - this.S[1]!;
    D.illustrationTag(c, 'ILLUSTRATION · the Jump ink, redrawn', 1888, 70, false, pr(t, this.S[1]!, this.S[1]! + 0.3));
    const x = 120;
    // the kicker fades in once the ink has slid clear of it
    D.text(c, 'LAUNCH VIDEOS WITH CLAUDE CODE', x + 6, 318, 44, MONOB, INK, { sp: 3, a: pr(u, 0.28, 0.42) });
    const tc = this.S[1]! + 0.3;
    D.dropWord(c, 'CINETIC', x, 505, 200, HEAD, INK, t, tc, 0.04);
    const cw = measure('CINETIC', HEAD, 200);
    const vk = ob(pr(t, tc + 0.42, tc + 0.7, ease.linear));
    if (vk > 0) D.pill(c, 'v3', x + cw + 70, 440, 44, { fill: CORAL, col: '#FFFFFF', fam: HEAD, s: vk, rot: -0.1 });
    const ws: [string, string][] = [['a free', 'free1'], [' motion', 'motion'], [' design', 'design'], [' skill', 'skill1']];
    let xx = x + 8;
    for (const [s, k] of ws) {
      const p = ob(pr(t, this.s(k, -0.08), this.s(k, 0.2), ease.linear));
      if (p > 0) { c.save(); c.translate(xx, 628 + (1 - p) * 30); c.globalAlpha = clamp(p * 1.4); D.text(c, s, 0, 0, 70, BODY, k === 'free1' ? CORAL : INK); c.restore(); }
      xx += measure(s, BODY, 70);
    }
    const q = pr(t, this.s('coding', -0.1), this.s('coding', 0.25), ease.outCubic);
    if (q > 0) D.text(c, 'for coding agents', x + 8, 726 + (1 - q) * 36, 70, BODY, COBALT, { a: q });
    D.stroke(c, x + 12, 752, x + 8 + measure('for coding agents', BODY, 70), pr(t, this.s('agents', -0.1), this.s('agents', 0.35), ease.outQuad), TANGERINE, 12);
    const m = ob(pr(t, this.s('free1', 0.02), this.s('free1', 0.3), ease.linear));
    if (m > 0) { D.pill(c, 'MIT', x + 80, 846, 34, { fill: INK, s: m }); D.pill(c, 'free', x + 230, 846, 34, { fill: 'none', col: INK, line: INK, s: m }); }
    const [jx, jy] = this.proj(this.hero.mesh.position.x, this.hero.mesh.position.y);
    this.word(c, 'jump', jx, jy + 6, 190 * this.hero.mesh.scale.x);
  }

  // 2: licence, stars, trending
  s2(c: C, t: number) {
    const T0 = this.S[2]!, u = t - T0;
    D.illustrationTag(c, 'ILLUSTRATION · GitHub numbers as of 22 Dec 2026', 1888, 70, false);
    const k = ease.outBack(clamp(u / 0.45), 1.1);
    const x = 100 - (1 - k) * 120, y = 130;
    D.card(c, x, y, 1020, 700, { r: 26 });
    // repo header
    c.strokeStyle = GREY; c.lineWidth = 4; rr(c, x + 44, y + 48, 38, 46, 5); c.stroke(); c.beginPath(); c.moveTo(x + 54, y + 48); c.lineTo(x + 54, y + 94); c.stroke();
    D.text(c, 'Leonxlnx / ', x + 104, y + 86, 46, LIGHT, COBALT);
    D.text(c, 'cinetic', x + 104 + measure('Leonxlnx / ', LIGHT, 46), y + 86, 46, D.HEAD, COBALT);
    D.pill(c, 'Public', x + 900, y + 70, 24, { fill: 'none', col: GREY, line: SOFT });
    D.text(c, 'Cinematic launch films and motion design', x + 46, y + 162, 36, BODY, INK);
    D.text(c, 'from code, directed by your coding agent.', x + 46, y + 208, 36, BODY, INK);
    let tx = x + 46;
    for (const [n, tag] of ['agent-skills', 'claude-code', 'motion-design', 'remotion'].entries()) {
      const p = ob(pr(t, T0 + 0.35 + n * 0.08, T0 + 0.6 + n * 0.08, ease.linear));
      const w = measure(tag, MONO, 26) + 36;
      if (p > 0) D.pill(c, tag, tx + w / 2, y + 268, 26, { fill: rgb(COBALT, 0.12), col: COBALT, fam: MONO, s: p, pad: 18 });
      tx += w + 14;
    }
    c.fillStyle = rgb(INK, 0.09); c.fillRect(x + 40, y + 326, 940, 3);
    // licence
    const lx = x + 50, ly = y + 410;
    c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(lx + 20, ly - 34); c.lineTo(lx + 20, ly + 12); c.moveTo(lx - 2, ly - 26); c.lineTo(lx + 42, ly - 26); c.stroke();
    c.beginPath(); c.arc(lx - 2, ly - 8, 12, 0, Math.PI); c.arc(lx + 42, ly - 8, 12, 0, Math.PI); c.stroke();
    D.text(c, 'MIT license', x + 118, ly + 4, 54, D.HEAD, INK);
    D.ring(c, x + 286, ly - 14, 176, 50, pr(t, this.s('mit', 0.05), this.s('licensed', 0.2), ease.outQuad), CORAL, 7, 3);
    // stars (the counters read a frame-snapped clock: motion-blur sub-frames must never blend different digits); the count
    // starts as the card lands, so it never sits at "0 stars"
    const tq = Math.round(t * 30) / 30;
    const sk = pr(tq, T0 + 0.2, this.s('stars', 0.35), ease.outCubic);
    const sv = Math.round(lerp(0, 9177, sk) / 1);
    star(c, x + 84, y + 576, 46, YELLOW);
    D.text(c, thousands(sv), x + 150, y + 618, 130, WIDE, INK);
    const nw = measure(thousands(sv), WIDE, 130);
    D.text(c, 'stars', x + 150 + nw + 48, y + 618, 54, LIGHT, GREY);
    const fw = measure('9,177', WIDE, 130);
    D.ring(c, x + 100 + fw / 2, y + 566, 90 + fw / 2, 100, pr(t, this.s('stars', -0.05), this.s('stars', 0.4), ease.outQuad), CORAL, 8, 5);
    // trending board
    const tn = this.s('number', -0.15);
    const bk = ease.outBack(clamp((t - T0 - 0.15) / 0.45), 1.1);
    const bx = 1180 + (1 - bk) * 200, by = 130;
    D.card(c, bx, by, 640, 700, { fill: INK, r: 26 });
    D.text(c, 'GitHub Trending', bx + 40, by + 84, 46, D.HEAD, PAPER);
    D.text(c, '22 Dec 2026 · today', bx + 40, by + 128, 28, MONO, SOFT);
    for (let r = 0; r < 4; r++) {
      const ry = by + 170 + r * 92, p = pr(t, T0 + 0.34 + r * 0.09, T0 + 0.6 + r * 0.09, ease.outBack);
      if (p <= 0) continue;
      const me = r === 1 && t >= tn;
      const hit = me ? Math.exp(-(t - tn) / 0.12) : 0;
      c.save(); c.translate(bx + 30 + (1 - p) * 90, ry); c.globalAlpha = clamp(p * 1.3);
      c.translate(290, 38); c.scale(1 + 0.08 * hit, 1 + 0.08 * hit); c.translate(-290, -38);
      rr(c, 0, 0, 580, 76, 14); c.fillStyle = me ? TANGERINE : 'rgba(255,255,255,0.07)'; c.fill();
      D.text(c, String(r + 1), 30, 52, 38, MONOB, me ? INK : SOFT);
      if (me) { D.text(c, 'Leonxlnx/cinetic', 80, 50, 32, MONOB, INK); star(c, 430, 38, 15, INK); D.text(c, '+1,926', 454, 50, 30, MONOB, INK); }
      else { rr(c, 84, 22, 250 + 90 * hash(r, 5), 16, 8); c.fillStyle = 'rgba(255,255,255,0.16)'; c.fill(); rr(c, 84, 46, 170 + 80 * hash(r, 6), 10, 5); c.fill(); }
      c.restore();
    }
    const wk = pr(tq, this.s('trending', -0.05), this.s('trending', 0.5), ease.outCubic);
    if (wk > 0) { D.text(c, '+' + thousands(lerp(0, 6203, wk)), bx + 40, by + 600, 96, WIDE, TANGERINE, { a: wk }); D.text(c, 'stars this week', bx + 44, by + 652, 32, BODY, PAPER, { a: wk }); }
    // the stamp, in the repo card's free space beside the licence (clear of the star count and the weekly count)
    const tw = this.s('two', -0.05);
    if (t >= tw) {
      const s = 1 + 0.9 * Math.pow(1 - clamp((t - tw) / 0.16), 3);
      c.save(); c.translate(912, 538); c.rotate(-0.12); c.scale(s, s); c.globalAlpha = clamp((t - tw) / 0.06);
      rr(c, -175, -100, 350, 200, 26); c.fillStyle = CORAL; c.fill();
      c.lineWidth = 6; c.strokeStyle = '#FFFFFF'; rr(c, -162, -87, 324, 174, 18); c.stroke();
      D.text(c, '#2', 0, 28, 120, WIDE, '#FFFFFF', { align: 'center' });
      D.text(c, 'TRENDING 22 DEC', 0, 68, 28, MONOB, '#FFFFFF', { align: 'center', sp: 2 });
      c.restore();
    }
  }

  // 3: install, brief, three films
  s3(c: C, t: number) {
    const T0 = this.S[3]!;
    D.illustrationTag(c, 'ILLUSTRATION · commands and brief from the README', 1888, 62, false);
    const k = ease.outCubic(clamp((t - T0) / 0.35));
    // the terminal starts mid-screen and slides up as the brief arrives, so the page is never mostly blank
    const tg = this.s('give', -0.1);
    c.save(); c.translate(0, (1 - pr(t, tg - 0.25, tg + 0.1, ease.inOutCubic)) * 300);
    D.card(c, 140, 92 - (1 - k) * 80, 1640, 196, { fill: INK, r: 22 });
    D.windowChrome(c, 140, 92 - (1 - k) * 80, 1640, '', true);
    const cmd = 'npx skills add Leonxlnx/cinetic --skill cinetic-studio';
    const t1 = this.s('add', -0.05), t2 = this.s('command', 0.25);
    const n = Math.round(cmd.length * pr(t, t1, t2, ease.linear));
    D.text(c, '$', 190, 232, 46, MONOB, TANGERINE);
    const w = D.code(c, [['npx skills add ', PAPER], ['Leonxlnx/cinetic ', '#8FB4FF'], ['--skill cinetic-studio', '#FFB38A']], 242, 232, 46, n);
    D.caret(c, 242 + w, 232, 46, PAPER, t < t2 + 0.2 || Math.floor(t * 2.4) % 2 === 0);
    // plugins, right after the command
    for (const [j, s] of ['or a Codex CLI plugin', 'or a Claude Code plugin'].entries()) {
      const p = ob(pr(t, t2 + 0.05 + j * 0.14, t2 + 0.35 + j * 0.14, ease.linear));
      if (p > 0) D.pill(c, s, 1170 + j * 380, 130 - (1 - k) * 80, 28, { fill: 'rgba(255,255,255,0.12)', col: PAPER, s: p });
    }
    c.restore();
    // the brief
    const pk = ease.outBack(clamp((t - tg) / 0.4), 1.05);
    if (t >= tg) {
      c.save(); c.translate(0, (1 - pk) * 60); c.globalAlpha = clamp((t - tg) / 0.15);
      D.card(c, 140, 328, 1640, 212, { r: 22 });
      D.pill(c, 'your coding agent', 330, 378, 28, { fill: COBALT });
      D.text(c, 'an example brief from the README', 1745, 386, 26, MONO, GREY, { align: 'right' });
      const b1 = 'Use $cinetic-studio to make a 20-second feature film', b2 = 'for our translator.';
      const m = Math.round((b1.length + b2.length) * pr(t, tg + 0.2, this.s('brief', 0.45), ease.linear));
      const w1 = D.code(c, [[b1, INK]], 182, 458, 42, m);
      const w2 = D.code(c, [[b2, INK]], 182, 512, 42, Math.max(0, m - b1.length));
      D.caret(c, 182 + (m > b1.length ? w2 : w1), m > b1.length ? 512 : 458, 42, COBALT, Math.floor(t * 2.4) % 2 === 0 || m < b1.length + b2.length);
      c.restore();
    }
    const films: [string, 'launch' | 'demo' | 'explain', string, string][] = [['LAUNCH FILM', 'launch', 'launch', COBALT], ['FEATURE DEMO', 'demo', 'feature', CORAL], ['EXPLAINER', 'explain', 'explainer', LAGOON]];
    films.forEach(([label, kind, word, col], j) => {
      const at = this.s(word, -0.06);
      if (t < at) return;
      const u = clamp((t - at) / 0.34), s = ease.outBack(u, 1.4);
      const x = 160 + j * 555, y = 586 + (1 - s) * 140;
      c.save(); c.translate(x + 245, y + 138); c.rotate((j - 1) * 0.018 * (1 + 0.6 * Math.exp(-(t - at) / 0.2) * Math.sin((t - at) * 14))); c.translate(-(x + 245), -(y + 138));
      c.globalAlpha = clamp(u * 2);
      D.card(c, x, y, 490, 300, { r: 18 });
      D.miniFilm(c, kind, x + 12, y + 12, 466, t + j);
      D.pill(c, label, x + 245, y + 304, 30, { fill: col, col: '#FFFFFF' });
      c.restore();
    });
  }

  // 4: script, animate, music, export check
  s4(c: C, t: number) {
    const T0 = this.S[4]!;
    D.illustrationTag(c, 'ILLUSTRATION · recreated, not the project’s screens', 1888, 62, false);
    D.dropWord(c, 'STUDIO HELPS YOUR AGENT', W / 2, 172, 84, HEAD, INK, t, T0 + 0.02, 0.018, { align: 'center' });
    D.text(c, 'the project says', W / 2, 228, 30, MONOB, GREY, { align: 'center', sp: 3, a: pr(t, T0 + 0.3, T0 + 0.6) });
    const steps: [string, string, string][] = [['write the script', 'helps', COBALT], ['animate the art', 'animate', CORAL], ['cut to music', 'cut4', LAGOON], ['check the export', 'check', VIOLET]];
    // the thread that joins them
    const prog = pr(t, this.s('write', 0), this.s('export', 0.2), ease.inOutQuad);
    c.strokeStyle = rgb(INK, 0.16); c.lineWidth = 8; c.beginPath(); c.moveTo(150, 290); c.lineTo(1770, 290); c.stroke();
    c.strokeStyle = TANGERINE; c.beginPath(); c.moveTo(150, 290); c.lineTo(150 + 1620 * prog, 290); c.stroke();
    c.fillStyle = TANGERINE; c.beginPath(); c.arc(150 + 1620 * prog, 290, 15, 0, TAU); c.fill();
    steps.forEach(([label, word, col], j) => {
      const at = this.s(word, -0.08);
      const enter = ease.outBack(clamp((t - T0 - 0.12 - j * 0.07) / 0.45), 1.1);
      const on = pr(t, at, at + 0.3, ease.outCubic);
      const x = 92 + j * 452, y = 340 + (1 - enter) * 200 - on * 24;
      c.save(); c.globalAlpha = clamp(enter);
      D.card(c, x, y, 420, 520, { r: 22 });
      rr(c, x, y, 420, 86, [22, 22, 0, 0]); c.fillStyle = on > 0.5 ? col : PAPER2_(); c.fill();
      D.text(c, `${j + 1}`, x + 30, y + 60, 44, WIDE, on > 0.5 ? '#FFFFFF' : SOFT);
      D.text(c, label, x + 86, y + 56, 33, D.HEAD, on > 0.5 ? '#FFFFFF' : GREY);
      c.globalAlpha *= 0.35 + 0.65 * on;
      const tt = Math.max(0, t - at);
      if (j === 0) this.cardScript(c, x, y + 110, tt);
      else if (j === 1) this.cardAnimate(c, x, y + 110, tt);
      else if (j === 2) this.cardMusic(c, x, y + 110, tt);
      else this.cardCheck(c, x, y + 110, tt);
      c.restore();
    });
  }
  cardScript(c: C, x: number, y: number, t: number) {
    const rows: [string, string][] = [['00.0', 'open on the result'], ['01.8', 'show the change'], ['04.2', 'name the product'], ['06.0', 'give the reason'], ['08.5', 'let it be read']];
    rows.forEach(([tc, s], k) => {
      const p = pr(t, k * 0.16, k * 0.16 + 0.45, ease.linear);
      D.text(c, tc, x + 30, y + 40 + k * 66, 24, MONOB, COBALT);
      D.text(c, s.slice(0, Math.round(s.length * p)), x + 108, y + 40 + k * 66, 26, MONO, INK);
      c.fillStyle = rgb(COBALT, 0.14); c.fillRect(x + 30, y + 54 + k * 66, 360 * p, 6);
    });
    c.fillStyle = INK; c.fillRect(x + 30, y + 362, 360, 8);
    c.fillStyle = TANGERINE; c.beginPath(); c.arc(x + 30 + ((t * 0.35) % 1) * 360, y + 366, 12, 0, TAU); c.fill();
  }
  cardAnimate(c: C, x: number, y: number, t: number) {
    const path = (u: number): [number, number] => [x + 60 + 300 * u, y + 190 - 150 * Math.sin(u * Math.PI)];
    c.strokeStyle = rgb(INK, 0.25); c.lineWidth = 3; c.setLineDash([7, 9]); c.beginPath();
    for (let i = 0; i <= 30; i++) { const [px, py] = path(i / 30); if (i) c.lineTo(px, py); else c.moveTo(px, py); }
    c.stroke(); c.setLineDash([]);
    const phase = (t * 0.55) % 1;
    for (let k = 6; k >= 0; k--) {
      const u = ease.inOutCubic(clamp(phase - k * 0.045));
      const [px, py] = path(u);
      const squash = k === 0 && (u < 0.05 || u > 0.95) ? 0.75 : 1;
      c.fillStyle = k === 0 ? CORAL : rgb(CORAL, 0.1 + 0.05 * (6 - k));
      c.beginPath(); c.ellipse(px, py, 34 / squash, 34 * squash, 0, 0, TAU); c.fill();
    }
    c.fillStyle = rgb(INK, 0.06); c.fillRect(x + 40, y + 240, 340, 130);
    c.strokeStyle = INK; c.lineWidth = 4; c.beginPath();
    for (let i = 0; i <= 40; i++) { const u = i / 40; const px = x + 50 + 320 * u, py = y + 360 - 110 * ease.inOutCubic(u); if (i) c.lineTo(px, py); else c.moveTo(px, py); }
    c.stroke();
    c.fillStyle = TANGERINE; c.beginPath(); c.arc(x + 50 + 320 * phase, y + 360 - 110 * ease.inOutCubic(phase), 10, 0, TAU); c.fill();
    D.text(c, 'ease in, ease out', x + 210, y + 400, 24, MONO, GREY, { align: 'center' });
  }
  cardMusic(c: C, x: number, y: number, t: number) {
    const beat = 60 / 112, ph = (t / beat) % 1;
    for (let i = 0; i < 46; i++) {
      const h = 16 + 150 * Math.abs(noise1(i * 0.57, 9)) * (i % 4 === 0 ? 1.25 : 0.75) * (1 + 0.45 * Math.max(0, Math.cos(ph * TAU)) * (i % 4 === 0 ? 1 : 0.2));
      c.fillStyle = i % 4 === 0 ? LAGOON : rgb(LAGOON, 0.45);
      c.fillRect(x + 28 + i * 8, y + 120 - h / 2, 5, h);
    }
    for (let k = 0; k < 4; k++) {
      const u = clamp((t - 0.25 - k * 0.22) / 0.3), bx = x + 28 + (k * 12 + 2) * 8, off = (1 - ease.outBack(u)) * 46;
      if (u <= 0) continue;
      c.fillStyle = INK; c.fillRect(bx + off, y + 10, 5, 222);
      D.pill(c, 'cut', bx + off + 2, y + 260, 22, { fill: INK, col: PAPER, fam: MONOB, pad: 12 });
    }
    const hx = x + 28 + ((t * 0.3) % 1) * 366;
    c.fillStyle = TANGERINE; c.fillRect(hx, y + 4, 4, 236);
    D.text(c, 'cuts on the beat', x + 210, y + 340, 26, MONO, GREY, { align: 'center' });
  }
  cardCheck(c: C, x: number, y: number, t: number) {
    const items = ['frames', 'colour', 'audio', 'reading time'];
    items.forEach((s, k) => {
      const yy = y + 46 + k * 82, p = pr(t, 0.12 + k * 0.2, 0.34 + k * 0.2, ease.outBack);
      rr(c, x + 34, yy - 30, 52, 52, 10); c.fillStyle = p > 0 ? VIOLET : rgb(INK, 0.07); c.fill();
      if (p > 0) { c.save(); c.translate(x + 60, yy - 4); c.scale(p, p); check(c, 0, 0, 16, '#FFFFFF', 7); c.restore(); }
      D.text(c, s, x + 112, yy + 8, 36, BODY, INK);
    });
    D.text(c, 'of the exported file', x + 210, y + 388, 24, MONO, GREY, { align: 'center' });
  }

  // 5: film + code, then three inks
  s5(c: C, t: number) {
    const T0 = this.S[5]!, tn = this.s('new', -0.25);
    D.illustrationTag(c, 'ILLUSTRATION · the Jump example, redrawn', 1888, 62, false);
    const out = ease.inCubic(clamp((t - tn) / 0.25));
    if (out < 1) {
      const k = ease.outBack(clamp((t - T0) / 0.45), 1.1);
      const tc = this.s('code5', -0.15), ck = ease.outBack(clamp((t - tc) / 0.4), 1.1);
      c.save();
      // the film: centred on its own, it moves aside for the code and leaves to the left
      const fx = lerp(435, 120, pr(t, tc, tc + 0.45, ease.inOutCubic)) - (1 - k) * 200 - out * 1400;
      D.card(c, fx, 150, 1050, 690, { fill: INK, r: 24 });
      D.windowChrome(c, fx, 150, 1050, 'film.mp4', true);
      rr(c, fx + 34, 214, 982, 552, 14); c.fillStyle = PAPER; c.fill();
      c.save(); rr(c, fx + 34, 214, 982, 552, 14); c.clip();
      const z = (0.55 + 0.45 * ease.outBack(clamp((t - T0 - 0.05) / 0.6), 1.3)) * (1 + 0.08 * clamp((t - T0) / 3));
      c.drawImage(this.art.cobalt, fx + 525 - 500 * z, 490 - 278 * z, 1000 * z, 556 * z);
      this.word(c, 'jump', fx + 525, 498 + 4 * Math.sin(t * 3), 130 * z);
      c.restore();
      c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(fx + 40, 792, 970, 8);
      c.fillStyle = TANGERINE; c.fillRect(fx + 40, 792, 970 * clamp((t - T0) / 3.2), 8);
      // the code
      if (t >= tc) {
        const x = 1210 + (1 - ck) * 260 + out * 900;
        D.card(c, x, 150, 600, 690, { r: 24 });
        D.windowChrome(c, x, 150, 600, 'ink.py', false);
        D.text(c, '# the Jump example', x + 40, 280, 30, MONO, GREY);
        D.code(c, [['ink', INK], [' = ', GREY], ['"Cobalt"', COBALT]], x + 40, 366, 56, 1e9, MONOB);
        const sel = pr(t, this.s('change', -0.1), this.s('change', 0.2), ease.outQuad);
        if (sel > 0) { c.font = font(MONOB, 56); const pw = c.measureText('ink = ').width; rr(c, x + 34 + pw, 312, (c.measureText('"Cobalt"').width + 12) * sel, 72, 8); c.fillStyle = rgb(COBALT, 0.2); c.fill(); }
        D.ring(c, x + 378, 348, 168, 56, pr(t, this.s('change', 0), this.s('change', 0.45), ease.outQuad), CORAL, 7, 9);
        D.text(c, 'python examples/jump/ink.py', x + 40, 540, 30, MONO, INK);
        D.text(c, '  --frame 270', x + 40, 588, 30, MONO, INK);
        D.text(c, 'writes Cobalt-270.png', x + 40, 700, 28, MONO, GREY);
      }
      c.restore();
    }
    if (t >= tn + 0.18) {
      const names: [InkName, string][] = [['cobalt', 'cobalt'], ['coral', 'coral'], ['lagoon', 'lagoon']];
      D.dropWord(c, 'ONE WORD. NEW INK.', W / 2, 172, 100, WIDE, INK, t, tn + 0.35, 0.022, { align: 'center' });
      names.forEach(([ink, word], j) => {
        const at = this.s(word, -0.07), pre = ease.outBack(clamp((t - tn - 0.18 - j * 0.08) / 0.45), 1.05);
        const x = 70 + j * 605, y = 250 + (1 - pre) * 900;
        const hit = t >= at ? Math.exp(-(t - at) / 0.12) : 0;
        c.save(); c.translate(x + 285, y + 300); c.scale(1 + 0.05 * hit, 1 + 0.05 * hit); c.translate(-(x + 285), -(y + 300));
        D.card(c, x, y, 570, 600, { r: 24 });
        if (t >= at) {
          const g = ease.outBack(clamp((t - at) / 0.3), 1.6);
          c.save(); rr(c, x + 18, y + 18, 534, 440, 14); c.clip();
          c.drawImage(this.art[ink], x + 285 - 430 * g, y + 240 - 240 * g, 860 * g, 478 * g);
          this.word(c, 'jump', x + 285, y + 240, 118 * g);
          c.restore();
        } else {
          c.save(); c.setLineDash([14, 14]); c.lineDashOffset = -t * 40; c.strokeStyle = SOFT; c.lineWidth = 4;
          blobPath(c, x + 285, y + 240, 190, 115, 21 + j, 0.15 * Math.sin(t * 1.3 + j));
          c.stroke(); c.restore();
          D.text(c, '?', x + 285, y + 285 + 6 * Math.sin(t * 4 + j * 1.7), 130, WIDE, SOFT, { align: 'center' });
        }
        const label = `ink = "${ink[0]!.toUpperCase()}${ink.slice(1)}"`;
        c.font = font(MONOB, 44); const lw = c.measureText(label).width;
        D.code(c, [['ink', INK], [' = ', GREY], [`"${ink[0]!.toUpperCase()}${ink.slice(1)}"`, t >= at ? INK_MID[ink] : SOFT]], x + 285 - lw / 2, y + 545, 44, 1e9, MONOB);
        c.restore();
      });
    }
  }

  // 6: the director's questions
  s6(c: C, t: number) {
    const q1 = this.s('move', -0.45), q2 = this.s('shot', -0.62), q3 = this.s('where', -0.12), T0 = this.S[6]!;
    D.illustrationTag(c, 'ILLUSTRATION', 1888, 62, false);
    if (t < q1) {
      D.text(c, 'the README frames it as', W / 2, 380, 40, MONOB, GREY, { align: 'center', sp: 3, a: pr(t, T0 + 0.05, T0 + 0.35) });
      D.dropWord(c, 'CREATIVE', W / 2, 560, 170, WIDE, INK, t, this.s('creative', -0.05), 0.03, { align: 'center' });
      D.dropWord(c, 'DECISIONS', W / 2, 735, 170, WIDE, CORAL, t, this.s('decisions', -0.05), 0.035, { align: 'center' });
      D.stroke(c, 620, 775, 1300, pr(t, this.s('decisions', 0.2), this.s('decisions', 0.55), ease.outQuad), TANGERINE, 22);
      return;
    }
    const head = (s: string, s2: string, at: number, col: string) => {
      const k = clamp((t - at) / 0.18), sc = 1 + 0.3 * Math.pow(1 - k, 3);
      c.save(); c.translate(W / 2, 200); c.scale(sc, sc); c.globalAlpha = clamp((t - at) / 0.07);
      D.text(c, s, 0, 0, 110, WIDE, INK, { align: 'center' });
      D.text(c, s2, 0, 122, 110, WIDE, col, { align: 'center' });
      c.restore();
    };
    if (t < q2) {
      head('WHAT SHOULD', 'MOVE FIRST?', q1, COBALT);
      const shapes: [number, string, number][] = [[560, COBALT, 0], [960, CORAL, 1], [1360, LAGOON, 2]];
      for (const [x, col, k] of shapes) {
        const at = q1 + 0.35 + k * 0.28, u = clamp((t - at) / 0.5);
        const lift = Math.sin(u * Math.PI) * 120, sq = u > 0.82 && u < 1 ? 1 - 0.18 * Math.sin(((u - 0.82) / 0.18) * Math.PI) : 1;
        c.save(); c.translate(x, 670 - lift); c.scale(2 - sq, sq); c.rotate(k === 1 ? u * Math.PI / 2 : 0); c.fillStyle = col;
        if (k === 0) { c.beginPath(); c.arc(0, 0, 92, 0, TAU); c.fill(); }
        else if (k === 1) { rr(c, -86, -86, 172, 172, 20); c.fill(); }
        else { c.beginPath(); c.moveTo(0, -110); c.lineTo(108, 82); c.lineTo(-108, 82); c.closePath(); c.fill(); }
        c.restore();
        if (t > at) D.pill(c, String(k + 1), x, 850, 44, { fill: INK, fam: WIDE, s: ob(clamp((t - at) / 0.25)) });
        c.fillStyle = rgb(INK, 0.1); c.beginPath(); c.ellipse(x, 778, 100 - lift * 0.3, 14, 0, 0, TAU); c.fill();
      }
    } else if (t < q3) {
      head('HOW CAN ONE SHOT', 'BECOME ANOTHER?', q2, CORAL);
      const ax = 300, bx = 1180, y = 440, w = 440, h = 360;
      D.card(c, ax, y, w, h, { fill: '#0E1D63', r: 18 }); D.card(c, bx, y, w, h, { fill: INK, r: 18 });
      D.pill(c, 'shot A', ax + w / 2, y + h + 44, 30, { fill: INK });
      D.pill(c, 'shot B', bx + w / 2, y + h + 44, 30, { fill: INK });
      const t0 = q2 + 0.4;
      for (let j = 0; j < 260; j++) {
        const a = hash(j, 201) * TAU, r = Math.sqrt(hash(j, 202)) * 118;
        const x0 = ax + w / 2 + Math.cos(a) * r, y0 = y + h / 2 + Math.sin(a) * r;
        const sa = hash(j, 203) * TAU, spike = 0.55 + 0.45 * Math.pow(Math.abs(Math.cos(sa * 2.5)), 6), sr = Math.sqrt(hash(j, 204)) * 150 * spike;
        const x1 = bx + w / 2 + Math.cos(sa) * sr, y1 = y + h / 2 + Math.sin(sa) * sr;
        const u = ease.inOutCubic(clamp((t - t0 - hash(j, 205) * 0.55) / 0.75));
        c.fillStyle = u > 0.55 ? (j % 5 === 0 ? TANGERINE : CORAL) : j % 6 === 0 ? '#A6E1FF' : '#4D86FF';
        const mx = lerp(x0, x1, u), my = lerp(y0, y1, u) - Math.sin(u * Math.PI) * (60 + 90 * hash(j, 206));
        c.beginPath(); c.arc(mx, my, 8 + 3 * Math.sin(u * Math.PI), 0, TAU); c.fill();
      }
      D.text(c, 'ink transfer', W / 2, 908, 30, MONOB, GREY, { align: 'center' });
    } else {
      head('WHERE DOES THE', 'EDIT SLOW DOWN?', q3, LAGOON);
      const x = 180, y = 520, w = 1560;
      D.card(c, x, y, w, 300, { r: 18 });
      const n = 70, hx = clamp((t - q3 - 0.2) / 2.2);
      for (let j = 0; j < n; j++) {
        const slow = j > 30 && j < 45;
        const h = slow ? 18 + 14 * hash(j, 301) : 60 + 170 * Math.abs(noise1(j * 0.31, 33)) + 30 * hash(j, 302);
        const lit = j / n <= hx;
        const flag = slow && t > this.s('slow', -0.1);
        c.fillStyle = flag ? CORAL : lit ? LAGOON : rgb(LAGOON, 0.3);
        const gr = ease.outCubic(clamp((t - q3 - j * 0.006) / 0.35));
        c.fillRect(x + 30 + j * ((w - 60) / n), y + 260 - h * gr, (w - 60) / n - 6, h * gr);
      }
      c.fillStyle = INK; c.fillRect(x + 30 + (w - 60) * hx, y + 24, 6, 252);
      if (t > this.s('slow', -0.1)) {
        const k = ob(clamp((t - this.s('slow', -0.1)) / 0.3));
        D.pill(c, 'little changes here', x + 30 + (w - 60) * (37.5 / n), y - 36, 34, { fill: CORAL, col: '#FFFFFF', s: k });
      }
    }
  }

  // 7: the pace script
  s7(c: C, t: number) {
    const T0 = this.S[7]!;
    D.illustrationTag(c, 'ILLUSTRATION · tempo.py measures, you decide', 1888, 62, false);
    D.dropWord(c, 'WHERE LITTLE CHANGES', 140, 190, 96, HEAD, INK, t, T0 + 0.05, 0.02);
    D.text(c, 'a rough cut, sampled ten times a second', 146, 246, 30, MONOB, GREY, { sp: 2, a: pr(t, T0 + 0.3, T0 + 0.6) });
    const dips: [number, number][] = [[4, 6], [11, 13]];
    const slow = (i: number) => dips.some(([a, b]) => i >= a && i <= b);
    const n = 16, fw = 94, gap = 8, x0 = 148;
    for (let i = 0; i < n; i++) {
      const p = ease.outBack(clamp((t - T0 - 0.15 - i * 0.025) / 0.3), 1.2);
      const x = x0 + i * (fw + gap), y = 292 + (1 - p) * 40;
      c.save(); c.globalAlpha = clamp(p);
      rr(c, x, y, fw, 62, 7); c.fillStyle = INK; c.fill();
      const still = slow(i), k = still ? (i < 8 ? 4 : 11) : i;
      c.fillStyle = [COBALT, TANGERINE, LAGOON, PINK, YELLOW, VIOLET][k % 6]!;
      c.beginPath(); c.arc(x + 18 + ((k * 13) % 58), y + 20 + ((k * 7) % 22), 12, 0, TAU); c.fill();
      c.fillRect(x + 10, y + 46, 20 + ((k * 17) % 56), 6);
      // the playhead runs along the strip before the graph draws
      const play = Math.floor((t - T0 - 0.55) * 14);
      if (play === i && t < this.s('flags', -0.35)) { c.strokeStyle = TANGERINE; c.lineWidth = 7; rr(c, x - 3, y - 3, fw + 6, 68, 9); c.stroke(); }
      c.restore();
    }
    const pts = [62, 88, 70, 94, 16, 12, 18, 80, 66, 90, 72, 14, 20, 16, 78, 96];
    const gx = (i: number) => x0 + i * (fw + gap) + fw / 2, gy = (v: number) => 700 - v * 3.05;
    const scan = pr(t, this.s('flags', -0.35), this.s('changes', 0.35), ease.inOutQuad);
    c.strokeStyle = rgb(INK, 0.12); c.lineWidth = 2;
    for (const v of [0, 50, 100]) { c.beginPath(); c.moveTo(x0, gy(v)); c.lineTo(x0 + n * (fw + gap) - gap, gy(v)); c.stroke(); }
    D.text(c, 'visual change', x0, 388, 26, MONO, GREY);
    c.save(); c.beginPath(); c.rect(x0, 370, (n * (fw + gap) - gap) * Math.max(0.0001, scan), 340); c.clip();
    c.beginPath(); c.moveTo(gx(0), gy(0));
    for (let i = 0; i < n; i++) c.lineTo(gx(i), gy(pts[i]!));
    c.lineTo(gx(n - 1), gy(0)); c.closePath(); c.fillStyle = rgb(LAGOON, 0.25); c.fill();
    c.beginPath(); for (let i = 0; i < n; i++) if (i) c.lineTo(gx(i), gy(pts[i]!)); else c.moveTo(gx(i), gy(pts[i]!));
    c.strokeStyle = LAGOON; c.lineWidth = 9; c.lineJoin = 'round'; c.stroke();
    c.restore();
    const sx = x0 + (n * (fw + gap) - gap) * scan;
    if (scan > 0 && scan < 1) { c.fillStyle = INK; c.fillRect(sx - 3, 280, 6, 430); }
    dips.forEach(([a, b], j) => {
      const at = this.s('little', -0.1) + j * 0.22;
      if (t < at) return;
      const k = ob(clamp((t - at) / 0.32));
      const L = x0 + a * (fw + gap) - 8, R = x0 + b * (fw + gap) + fw + 8;
      c.strokeStyle = CORAL; c.lineWidth = 9; c.save(); c.translate((L + R) / 2, 540); c.scale(k, 1); c.translate(-(L + R) / 2, -540);
      rr(c, L, 274, R - L, 452, 16); c.stroke(); c.restore();
      D.pill(c, 'little changes', (L + R) / 2, 748, 32, { fill: CORAL, col: '#FFFFFF', s: k });
    });
    D.card(c, 140, 790, 1100, 90, { fill: INK, r: 16 });
    const n2 = Math.round(62 * pr(t, this.s('flags', -0.2), this.s('rough', 0.2), ease.linear));
    D.code(c, [['$ ', TANGERINE], ['python .../scripts/tempo.py rough.mp4 --out pace.json', PAPER]], 176, 848, 30, Math.max(2, n2));
    if (n2 < 3 && Math.floor(t * 2.4) % 2 === 0) D.caret(c, 214, 848, 30, PAPER, true);
    const tc = this.s('call', -0.1);
    if (t >= tc) {
      const k = pr(t, tc, tc + 0.45, ease.outCubic);
      c.save(); c.translate(1500, 830); c.rotate(-0.06);
      c.font = font(HAND, 118); const s = 'your call', w = c.measureText(s).width;
      c.beginPath(); c.rect(-w / 2 - 10, -110, (w + 30) * k, 160); c.clip();
      D.text(c, s, 0, 0, 118, HAND, COBALT, { align: 'center' });
      c.restore();
      D.stroke(c, 1340, 868, 1680, pr(t, tc + 0.3, tc + 0.6, ease.outQuad), TANGERINE, 12);
    }
  }

  // 8: more in the folder
  s8(c: C, t: number) {
    const T0 = this.S[8]!, te = Math.min(this.s('eight', -0.1), T0 + 0.15);
    D.illustrationTag(c, 'ILLUSTRATION · effect names from the docs', 1888, 62, false);
    D.dropWord(c, 'ALSO IN THE FOLDER', W / 2, 140, 82, HEAD, INK, t, T0 + 0.05, 0.02, { align: 'center' });
    const names = ['Resolution cut', 'Advancing matte', 'Open a seam', 'Moving bands', 'Ink transfer', 'Focus', 'Passing images', 'Light on contact'];
    names.forEach((n, i) => {
      const at = te + i * 0.11;
      const k = ease.outBack(clamp((t - at) / 0.35), 1.4);
      if (t < at) return;
      const col = i % 4, row = Math.floor(i / 4);
      const x = 92 + col * 440, y = 188 + row * 262;
      c.save(); c.translate(x + 200, y + 100); c.scale(k, k); c.translate(-(x + 200), -(y + 100));
      D.card(c, x, y, 400, 236, { r: 16 });
      D.effectDemo(c, i, x + 12, y + 12, 376, 166, t - at + i * 0.3);
      D.text(c, n, x + 200, y + 216, 29, D.HEAD, INK, { align: 'center' });
      c.restore();
    });
    const tr = this.s('timed', -0.12);
    if (t >= tr) {
      const k = ease.outBack(clamp((t - tr) / 0.4), 1.1);
      const x = 92, y = 724 + (1 - k) * 160;
      D.card(c, x, y, 840, 200, { r: 18 });
      D.pill(c, 'timed script rehearsal', x + 210, y + 42, 27, { fill: COBALT });
      const ws = ['One', 'line,', 'then', 'the', 'change,', 'then', 'the', 'name.'];
      let xx = x + 34; const cur = Math.floor((t - tr - 0.3) * 4.2);
      ws.forEach((w, j) => {
        const ww = measure(w, BODY, 38);
        if (j === cur % ws.length) { rr(c, xx - 8, y + 90, ww + 16, 54, 9); c.fillStyle = rgb(TANGERINE, 0.45); c.fill(); }
        D.text(c, w, xx, y + 130, 38, BODY, INK);
        D.text(c, (j * 0.42).toFixed(1), xx, y + 176, 20, MONO, GREY);
        xx += ww + 22;
      });
    }
    const tl = this.s('listening', -0.12);
    if (t >= tl) {
      const k = ease.outBack(clamp((t - tl) / 0.4), 1.1);
      const x = 972, y = 724 + (1 - k) * 160;
      D.card(c, x, y, 856, 200, { fill: INK, r: 18 });
      D.pill(c, 'listening room', x + 140, y + 42, 27, { fill: CORAL });
      const side = Math.floor((t - tl) / 0.62) % 2;
      [0, 1].forEach((s) => {
        const yy = y + 100 + s * 60, on = s === side;
        D.text(c, s ? 'B' : 'A', x + 34, yy + 10, 34, WIDE, on ? TANGERINE : GREY);
        for (let j = 0; j < 90; j++) {
          const h = 6 + 40 * Math.abs(noise1(j * 0.37 + s * 17, 51));
          c.fillStyle = on ? (s ? '#8FB4FF' : TANGERINE) : 'rgba(255,255,255,0.22)';
          c.fillRect(x + 90 + j * 8, yy - h / 2, 5, h);
        }
      });
      D.text(c, 'matched loudness', x + 830, y + 52, 24, MONO, SOFT, { align: 'right' });
    }
  }

  // 9: the catch
  s9(c: C, t: number) {
    const tc = this.s('catch', -0.08);
    D.illustrationTag(c, 'requirements: the project README', 1888, 70, true);
    const k = clamp((t - tc) / 0.16), s = 1 + 0.55 * Math.pow(1 - k, 3);
    if (t >= tc) {
      c.save(); c.translate(W / 2, 268); c.scale(s, s); c.globalAlpha = clamp((t - tc) / 0.05);
      D.text(c, 'THE CATCH', 0, 0, 190, WIDE, PAPER, { align: 'center' });
      c.restore();
      D.stroke(c, 520, 312, 1400, pr(t, tc + 0.1, tc + 0.4, ease.outQuad), TANGERINE, 24);
    }
    const ts = this.s('skill', -0.1);
    const p1 = ease.outBack(clamp((t - ts) / 0.35), 1.3);
    if (t >= ts) {
      c.save(); c.translate(0, (1 - p1) * 40); c.globalAlpha = clamp((t - ts) / 0.12);
      const a = 'A SKILL, ', b = 'NOT ', ax = measure(a, D.HEAD, 110), bx = measure(b, D.HEAD, 110), cx = measure('AN APP', D.HEAD, 110), x = (W - ax - bx - cx) / 2;
      D.text(c, a, x, 500, 110, D.HEAD, PAPER);
      D.text(c, b, x + ax, 500, 110, D.HEAD, CORAL);
      D.text(c, 'AN APP', x + ax + bx, 500, 110, D.HEAD, SOFT);
      D.stroke(c, x + ax + bx - 10, 466, x + ax + bx + cx + 10, pr(t, this.s('app', 0.02), this.s('app', 0.3), ease.outQuad), CORAL, 18);
      c.restore();
    }
    const ta = this.s('agent', -0.12);
    if (t >= ta) {
      const p = ease.outBack(clamp((t - ta) / 0.4), 1.2);
      c.save(); c.globalAlpha = clamp((t - ta) / 0.12); c.translate(0, (1 - p) * 50);
      D.card(c, 380, 582, 1160, 150, { fill: INK2, r: 24, line: 'rgba(255,255,255,0.14)' });
      // the agent: a terminal block that works
      rr(c, 420, 612, 90, 90, 18); c.fillStyle = TANGERINE; c.fill();
      D.text(c, '>_', 438, 673, 46, MONOB, INK);
      D.text(c, 'YOUR agent does the work', 546, 676, 64, D.HEAD, PAPER);
      const dots = Math.floor((t - ta) * 4) % 4;
      D.text(c, '.'.repeat(dots), 546 + measure('YOUR agent does the work', D.HEAD, 64) + 8, 676, 64, D.HEAD, TANGERINE);
      c.restore();
    }
    const chips: [string, number, string][] = [['Python 3.10+', this.s('python', -0.1), COBALT], ['FFmpeg · libx264 · ffprobe', this.s('ffmpeg', -0.1), LAGOON]];
    chips.forEach(([s2, at, col], j) => {
      const p = ob(clamp((t - at) / 0.35));
      if (t >= at) D.pill(c, s2, j ? 1180 : 620, 838, 46, { fill: col, col: '#FFFFFF', s: p });
    });
    if (t >= this.s('python')) D.text(c, 'for the local tools', W / 2, 928, 30, MONO, SOFT, { align: 'center', a: pr(t, this.s('python'), this.s('python', 0.3)) });
  }

  // 10: its own tests
  s10(c: C, t: number) {
    const T0 = this.S[10]!;
    D.illustrationTag(c, 'source: docs/evaluation.md', 1888, 70, true);
    D.dropWord(c, 'ITS OWN TESTS', 140, 188, 96, HEAD, PAPER, t, T0 + 0.02, 0.025);
    D.pill(c, 'earlier versions 0.1 – 1.0 · not v3', 392, 252, 32, { fill: TANGERINE, col: INK, s: ob(clamp((t - this.s('earlier', -0.1)) / 0.3)), a: t >= this.s('earlier', -0.1) ? 1 : 0 });
    const tb = this.s('blind', -0.15);
    D.text(c, 'NEUTRAL BLIND AI JUDGE', 146, 350, 40, MONOB, SOFT, { sp: 4, a: pr(t, tb, tb + 0.3) });
    const t7 = this.s('seven', -0.15);
    // while the voice sets up the test, the dots flip on "mixed" and a judge ring then looks at them one by one
    const tm = this.s('mixed', -0.05), tj = this.s('blind', -0.05), step = Math.max(0.05, (t7 - 0.1 - tj) / 23);
    const judged = t < tj ? -1 : Math.min(22, Math.floor((t - tj) / step));
    for (let i = 0; i < 23; i++) {
      const col = i < 12 ? i : i - 12, row = i < 12 ? 0 : 1;
      const x = 180 + col * 88 + row * 44, y = 430 + row * 96;
      const p = ease.outBack(clamp((t - T0 - 0.25 - i * 0.028) / 0.3), 1.6);
      if (p <= 0) continue;
      const fill = t >= t7 + i * 0.07 && i < 7;
      const u = clamp((t - tm - 0.7 * hash(i, 77)) / 0.34), flip = u > 0 && u < 1 ? Math.abs(Math.cos(Math.PI * u)) : 1;
      const r = 34 * p * (fill ? 1 + 0.18 * Math.exp(-(t - t7 - i * 0.07) / 0.12) : i === judged && t < t7 ? 1.12 : 1);
      c.fillStyle = fill ? TANGERINE : `rgba(255,255,255,${0.13 + 0.3 * (1 - flip) + (i === judged && t < t7 ? 0.2 : 0)})`;
      c.beginPath(); c.ellipse(x, y, r * flip, r, 0, 0, TAU); c.fill();
      if (fill) check(c, x, y, 13, INK, 7);
      else if (i <= judged && i < 23) { c.fillStyle = rgb(PAPER, 0.28); c.fillRect(x - 1.5, y - 22, 3, 44); }
      if (i === judged && t < t7) { c.strokeStyle = TANGERINE; c.lineWidth = 6; c.beginPath(); c.arc(x, y, 46, 0, TAU); c.stroke(); }
    }
    const n = Math.min(7, Math.max(0, Math.floor((Math.round(t * 30) / 30 - t7) / 0.07) + 1));
    if (t >= t7) {
      D.text(c, `${n}`, 1480, 520, 210, WIDE, TANGERINE, { align: 'right' });
      D.text(c, '/23', 1500, 520, 120, WIDE, PAPER);
      D.text(c, 'blind comparisons won', 1490, 590, 30, MONOB, SOFT, { align: 'center' });
    }
    const tbl = this.s('baseline', -0.1);
    D.text(c, 'baseline = the same agent with Remotion’s official skills · all judges are AI', 146, 656, 30, MONO, PAPER, { a: pr(t, tbl, tbl + 0.3) });
    D.text(c, 'checklist that favours the skill: 54 of 56 vs 41 of 56 (round 7)', 146, 712, 36, MONOB, SOFT, { a: pr(t, tbl + 0.25, tbl + 0.55) });
    // the time and token bars start on the count, so they can be read before the next flood
    const tt = this.s('seven', 0.45), t3 = this.s('triple', -0.1);
    if (t >= tt) {
      const rows: [string, number, number, string, string, number][] = [['time per run', 95, 33, '95 min cinetic', '33 min', 760], ['tokens per run', 626, 231, '626K cinetic', '231K', 870]];
      rows.forEach(([label, a, b, la, lb, y], j) => {
        const g = ease.outCubic(clamp((Math.round(t * 30) / 30 - tt - j * 0.2) / 0.6));
        D.text(c, label, 146, y + 24, 30, MONOB, PAPER, { a: clamp((t - tt - j * 0.2) / 0.2) });
        const W0 = 900, pulse3 = t >= t3 ? Math.exp(-(t - t3) / 0.25) : 0;
        rr(c, 460, y - 6, Math.max(2, W0 * g), 40, 8); c.fillStyle = TANGERINE; c.fill();
        rr(c, 460, y + 42, Math.max(2, W0 * (b / a) * g), 22, 6); c.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * pulse3})`; c.fill();
        D.text(c, la, 460 + W0 * g + 22, y + 28, 34, MONOB, TANGERINE);
        D.text(c, `${lb} baseline`, 460 + W0 * (b / a) * g + 22, y + 66, 34, MONO, SOFT);
      });
    }
    // "triple the time and tokens": one big figure beside both bars
    if (t >= t3) {
      const k = ease.outBack(clamp((t - t3) / 0.3), 2);
      c.save(); c.translate(1798, 850); c.scale(k, k); c.globalAlpha = clamp((t - t3) / 0.08);
      D.text(c, '≈3×', 0, 30, 92, WIDE, TANGERINE, { align: 'center' });
      c.restore();
    }
  }

  // 11: sources, not recordings
  s11(c: C, t: number) {
    const T0 = this.S[11]!;
    D.illustrationTag(c, 'ILLUSTRATION · the sound list points to sources', 1888, 62, false);
    const k = ease.outBack(clamp((t - T0) / 0.45), 1.05);
    const x = 300, y = 120 + (1 - k) * 200;
    D.card(c, x, y, 1320, 800, { r: 28 });
    D.dropWord(c, 'SOURCES, NOT RECORDINGS', W / 2, y + 120, 76, HEAD, INK, t, T0 + 0.12, 0.018, { align: 'center' });
    const rows: [string, string, string][] = [['a harp and winds take', 'source link', 'CC0'], ['a film cue', 'source link', 'CC BY'], ['a field recording', 'source link', 'check'], ['an instrument sample', 'source link', 'check']];
    rows.forEach(([name, link, lic], j) => {
      const at = T0 + 0.25 + j * 0.12, p = ease.outCubic(clamp((t - at) / 0.3)), ry = y + 190 + j * 128;
      c.save(); c.globalAlpha = p; c.translate((1 - p) * 80, 0);
      rr(c, x + 60, ry, 1200, 104, 14); c.fillStyle = rgb(INK, 0.045); c.fill();
      c.fillStyle = [COBALT, CORAL, LAGOON, VIOLET][j]!; c.beginPath(); c.arc(x + 122, ry + 52, 28, 0, TAU); c.fill();
      D.text(c, '♪', x + 122, ry + 66, 40, BODY, '#FFFFFF', { align: 'center' });
      D.text(c, name, x + 180, ry + 66, 40, BODY, INK);
      D.text(c, link + ' →', x + 700, ry + 64, 30, MONO, COBALT);
      // on "sources" each link is underlined in turn; on "not" each row's waveform is drawn and struck out
      const su = pr(t, this.s('sources', -0.05) + j * 0.12, this.s('sources', 0.25) + j * 0.12, ease.outQuad);
      if (su > 0) { c.font = font(MONO, 30); c.fillStyle = COBALT; c.fillRect(x + 700, ry + 74, c.measureText(link + ' →').width * su, 4); }
      const nw = pr(t, this.s('recordings', -0.35) + j * 0.08, this.s('recordings', 0.05) + j * 0.08, ease.outQuad);
      if (nw > 0) {
        for (let q = 0; q < 14; q++) {
          if (q / 14 > nw) break;
          const h = 10 + 34 * Math.abs(Math.sin(q * 2.3 + j) * Math.cos(q * 0.7 + j * 2));
          c.fillStyle = rgb(INK, 0.32); c.fillRect(x + 952 + q * 10, ry + 52 - h / 2, 5, h);
        }
        const sk = pr(t, this.s('recordings', 0.05) + j * 0.08, this.s('recordings', 0.3) + j * 0.08, ease.outQuad);
        if (sk > 0) { c.strokeStyle = CORAL; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 944, ry + 74); c.lineTo(x + 944 + 140 * sk, ry + 74 - 44 * sk); c.stroke(); }
      }
      D.pill(c, lic === 'check' ? '?' : lic, x + 1140, ry + 52, 30, { fill: 'none', col: GREY, line: SOFT, fam: MONOB });
      c.restore();
      const st = this.s('check11', -0.05) + j * 0.13;
      if (t >= st) {
        const s = 1 + 0.8 * Math.pow(1 - clamp((t - st) / 0.15), 3);
        c.save(); c.translate(x + 1118, ry + 54); c.rotate(-0.14 + 0.07 * (j % 2)); c.scale(s, s); c.globalAlpha = clamp((t - st) / 0.05);
        rr(c, -135, -36, 270, 72, 10); c.strokeStyle = CORAL; c.lineWidth = 6; c.stroke(); c.fillStyle = 'rgba(255,253,247,0.92)'; c.fill(); c.stroke();
        D.text(c, 'CHECK IT', 0, 13, 36, WIDE, CORAL, { align: 'center' });
        c.restore();
      }
    });
    D.text(c, 'check each licence, add any required credits', W / 2, y + 752, 34, BODY, INK, { align: 'center', a: pr(t, this.s('recordings', -0.2), this.s('recordings', 0.2)) });
  }

  // 12: outro
  s12(c: C, t: number) {
    const T0 = this.S[12]!;
    D.illustrationTag(c, 'ILLUSTRATION', 1888, 62, false);
    const [jx, jy] = this.proj(0, 30);
    D.dropWord(c, 'cinetic', jx, jy + 56, 180, HEAD, '#FFFFFF', t, T0 + 0.18, 0.04, { align: 'center' });
    const ws: [string, string][] = [['free', 'free'], ['MIT', 'mit12'], ['you keep the code', 'code12']];
    let tw = 0; ws.forEach(([s]) => { tw += measure(s, BODY, 56) + 90; });
    let x = (W - tw + 90) / 2;
    ws.forEach(([s, k], j) => {
      const p = ob(pr(t, this.s(k, -0.08), this.s(k, 0.2), ease.linear));
      const w = measure(s, BODY, 56);
      if (p > 0) D.pill(c, s, x + w / 2, 826, 50, { fill: [COBALT, INK, CORAL][j], col: '#FFFFFF', s: p, pad: 30 });
      x += w + 90;
    });
    D.text(c, 'github.com/Leonxlnx/cinetic', W / 2, 906, 34, MONOB, INK, { align: 'center', a: pr(t, this.s('code12'), this.s('code12', 0.4)) });
  }

  // ------------------------------------------------------------------ transitions, captions, subscribe
  flood(c: C, t: number, at: number, col: string, cx: number, cy: number, seed: number) {
    const a = at - 0.24, b = at + 0.3;
    if (t < a || t > b) return;
    const k = t < at ? ease.inCubic(clamp((t - a) / 0.24)) : 1 - ease.inOutCubic(clamp((t - at) / 0.3));
    if (k <= 0.001) return;
    c.fillStyle = col;
    blobPath(c, cx, cy, 1560 * k, 1320 * k, seed, t * 0.7);
    c.fill();
    for (let i = 0; i < 16; i++) {
      const an = hash(i, seed) * TAU, r = (1.18 + 0.4 * hash(i, seed + 1)) * k;
      c.beginPath(); c.arc(cx + Math.cos(an) * 1100 * r, cy + Math.sin(an) * 900 * r, (10 + 34 * hash(i, seed + 2)) * Math.min(1, k * 2), 0, TAU); c.fill();
    }
  }

  override top(c: C, f: Frame) {
    const t = f.t, S = this.S;
    this.flood(c, t, S[2]!, COBALT, 1500, 620, 3);
    this.flood(c, t, S[3]!, INK, 420, 260, 5);
    this.flood(c, t, S[4]!, TANGERINE, 1420, 760, 7);
    this.flood(c, t, S[5]!, CORAL, 520, 560, 9);
    this.flood(c, t, S[7]!, LAGOON, 1300, 300, 11);
    this.flood(c, t, S[8]!, VIOLET, 640, 700, 13);
    this.flood(c, t, S[9]!, INK, 960, 560, 15);
    this.flood(c, t, S[11]!, PAPER, 1500, 820, 17);
    this.flood(c, t, S[12]!, COBALT, 960, 540, 19);
    // the small reminder, mid-video, in a quiet corner
    const tm = this.ctx.end * 0.585;
    if (t >= tm && t < tm + 2.6) subscribe(c, t, tm, tm + 2.1, { x: 1668, y: 118, s: 0.42, dark: this.dark(t) });
    // end card
    const ts = this.s('subscribe', -0.15);
    if (t >= ts - 0.05) subscribe(c, t, ts, this.ctx.end - 0.45, { x: W / 2, y: 178, s: 0.86 });
    this.captions(c, t);
  }

  captions(c: C, t: number) {
    const dark = this.dark(t);
    const PILLS = [CORAL, COBALT, CORAL, LAGOON, VIOLET, COBALT, CORAL, LAGOON, COBALT, TANGERINE, TANGERINE, CORAL, COBALT];
    let pill = PILLS[0]!;
    drawCaps(c, this.caps, t, {
      cx: W / 2, y: CAP_Y, rise: 14,
      // a line keeps the colour of the section it starts in, even when the picture has moved on
      before: (_ctx, _box, ch) => { pill = PILLS[this.sec(ch.start + 0.05)]!; },
      word: (ctx, d) => {
        ctx.globalAlpha = d.a;
        ctx.font = font(D.HEAD, d.size); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
        if (d.state === 'on') {
          const pop = 1 + 0.06 * Math.exp(-Math.max(0, d.age) / 0.08);
          ctx.save(); ctx.translate(d.x + d.w / 2, d.y - d.size * 0.32); ctx.scale(pop, pop); ctx.translate(-(d.x + d.w / 2), -(d.y - d.size * 0.32));
          rr(ctx, d.x - 13, d.y - d.size * 0.9, d.w + 26, d.size * 1.18, 12); ctx.fillStyle = pill; ctx.fill();
          ctx.fillStyle = '#FFFFFF'; ctx.fillText(d.s, d.x, d.y);
          ctx.restore();
        } else {
          ctx.lineJoin = 'round'; ctx.lineWidth = 13; ctx.strokeStyle = dark ? rgb(INK, 0.95) : rgb(PAPER, 0.97); ctx.strokeText(d.s, d.x, d.y);
          ctx.fillStyle = dark ? (d.state === 'future' ? SOFT : PAPER) : d.state === 'future' ? GREY : INK; ctx.fillText(d.s, d.x, d.y);
        }
        ctx.globalAlpha = 1;
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, end = this.ctx.end, dark = this.dark(t);
    const pl = (t0: number, a: number, hl = 0.07) => (t >= t0 ? a * Math.pow(0.5, (t - t0) / hl) : 0);
    const flash = pl(this.s('turns'), 0.12) + pl(this.s('two', -0.05), 0.08) + pl(this.s('cobalt'), 0.05) + pl(this.s('coral'), 0.05) + pl(this.s('lagoon'), 0.05) + pl(this.s('catch', -0.08), 0.1);
    const zoom = 1 + pl(this.s('red'), 0.03, 0.12) + pl(this.s('two', -0.05), 0.025, 0.1) + pl(this.s('catch', -0.08), 0.03, 0.1) + pl(this.s('cobalt'), 0.012) + pl(this.s('coral'), 0.012) + pl(this.s('lagoon'), 0.012);
    const sh = (t0: number, a: number) => (t > t0 && t < t0 + 0.3 ? a * Math.exp(-(t - t0) / 0.07) : 0);
    const amp = sh(this.s('two', -0.05), 9) + sh(this.s('catch', -0.08), 12) + sh(this.s('check11', -0.05), 6);
    return {
      bloom: dark ? 0.3 : 0.12, bloomThreshold: 0.98, halation: dark ? 0.2 : 0.06, grain: dark ? 0.04 : 0.024, vignette: dark ? 0.36 : 0.1, ca: 0.25,
      flash, zoom, shake: [amp * Math.sin(t * 91), amp * Math.cos(t * 77)], fade: pr(t, end - 0.45, end - 0.02, ease.inOutCubic),
    };
  }
}

function PAPER2_() { return '#EDE7DA'; }
