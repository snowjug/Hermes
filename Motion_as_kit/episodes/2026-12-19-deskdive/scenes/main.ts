// The DeskDive video: a descent through the layers of a desktop (see sonar.ts for the look, panes.ts for what each glass pane shows).
//   0.0  hook: the demo's cursor draws a plan by itself; a 17 MB file card rolls up on the spoken "17"; "So where's the AI?" and the camera falls
//   8.2  pane 1: the logo, the request goes into the HUD pill, the model you plug in decides, the cursor clicks
//   15.3 pane 2 CAPTURE: 5.74 ms, a third of one 60 Hz frame      23.2 pane 3 BRAIN: any model, agents over MCP
//   35.8 pane 4 GATE: "Confirm action?" counts down until you press it      46.1 pane 5 HANDS: clicks in 10-15 ms, Escape twice, STOP ACK
//   56.4 the long dive: depth = time, a stopwatch to the model's 1,358.83 ms, then pane 6 to scale, "Fast hands, slow brain."
//   69.8 pane 7 what leaves your PC     80.0 pane 8 try it     86.3 surfacing: the logo, "you bring the brain", the subscribe card
// Every number is the project's own (README, notes, GitHub API: batch/deskdive/FACTS.md); drawn UI is tagged RECREATED / ILLUSTRATION.
import { W } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { font, measure } from '@engine/type';
import { keys, type Key } from '@engine/util';
import { subscribe } from '@kit/_subscribe';
import {
  Sonar, FOCUS, ASH, BONE, SIG, EMBER, AMBER, MONO, MONOM, MONOB, DISPW,
  clamp, ease, lerp, TAU, pr, ob, win, lab, rgb, chip, type PaneDef,
} from '@ep/sonar';
import * as S from '@ep/ddscreen';
import { PANE_Y, tabular, ring, paneBrain, paneModel, panePrivacy, paneTry, type Host } from '@ep/panes';
import { paneHook, paneDesktop, paneCapture, paneGate, paneHands } from '@ep/panes2';

type C = CanvasRenderingContext2D;
const sine = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u);
/** kicker and name of the layer titles, by pane index */
const TITLES: Record<number, [string, string]> = {
  2: ['LAYER 1', 'CAPTURE'], 3: ['LAYER 2', 'BRAIN'], 4: ['LAYER 3', 'GATE'], 5: ['LAYER 4', 'HANDS'],
  6: ['THE CATCH', 'THE MODEL'], 7: ['THE SMALL PRINT', 'WHAT LEAVES YOUR PC'], 8: ['FIRST DIVE', 'TRY IT'],
};
const REC = "RECREATED FROM README DEMO", BENCH = "RECREATED SCREEN · PROJECT'S NUMBER", NUMS = "PROJECT'S OWN NUMBERS · TOP-END PC", ILL = 'ILLUSTRATION';

export default class DeskDiveVideo extends Sonar implements Host {
  override gaugeMax = 175;
  /** the line starts, the beat length, the times the camera leaves / lands on pane i */
  L: number[] = [];
  bp = 60 / 76;
  dep: number[] = [];
  arr: number[] = [];

  build() {
    this.take('This cursor', ['cursor', 'itself', 'free', 'app', 'about', ['n17', '17'], 'megabytes', 'so', ['where', "where's"], 'ai']);
    this.take("It's called", ['called', 'deskdive', 'ask', 'voice', 'text', 'model', 'plug', 'decides', 'click']);
    this.take('Layer one', ['capture', 'typical', '1080p', 'frame', 'takes', 'under', 'six', 'milliseconds', 'remember', 'number']);
    this.take('Layer two', ['brain', 'bring', ['any1', 'any', 0], ['model3', 'model'], 'deepseek', 'ollama', ['any2', 'any', 1], 'openaicompatible', 'api', ['plug3', 'plug'], 'claude', 'codex', 'cursor', 'mcp', 'they', ['click3', 'click'], 'too']);
    this.take('Layer three', ['gate', ['clickg', 'click'], 'flags', 'destructive', 'freezes', 'until', 'confirm', ['model4', 'model'], ['mcp4', 'mcp'], 'skip']);
    this.take('Layer four', ['hands', 'clicks', 'land', 'ten', 'fifteen', ['ms5', 'milliseconds'], 'escape', 'twice', 'stops', 'acknowledged', 'eleven']);
    this.take('Now the catch', ['catch', ['local6', 'local'], 'test', ['deepseek6', 'deepseek'], 'one', 'point', 'four', 'seconds', 'answering', 'multistep', 'tasks', 'still', 'pause', 'turns', 'fast', ['hands6', 'hands'], 'slow', ['brain6', 'brain']]);
    this.take('With local', [['local7', 'local'], ['ollama7', 'ollama'], 'whisper', 'readme', 'nothing', 'leaves', 'machine', 'cloud', ['screenshots7', 'screenshots'], 'bill', 'use', 'gemini', 'live', 'streams', 'microphone']);
    this.take('Try it', ['install', 'command', ['dd1', 'deskdive', 0], 'doctor', ['dd2', 'deskdive', 1], 'bench']);
    this.take("That's DeskDive", [['free9', 'free'], 'open', 'source', ['bring9', 'bring'], ['brain9', 'brain'], 'subscribe', 'day']);
    this.L = this.ctx.lyrics.lines.map((l) => l.start);
    this.bp = 60 / this.ctx.audio.bpm;
    const L = this.L, bp = this.bp;
    // pane indexes: 0 hook, 1 desktop, 2 capture, 3 brain, 4 gate, 5 hands, 6 the model, 7 what leaves your PC, 8 try it
    this.dep = [this.s('so', -0.1), L[2]! - bp, L[3]! - bp, L[4]! - bp, L[5]! - bp, L[6]! + 0.05, L[7]! - bp, L[8]! - bp, L[9]! - bp];
    this.arr = [0, L[1]! - 0.65, L[2]! + bp, L[3]! + bp, L[4]! + bp, L[5]! + bp, this.s('seconds'), L[7]! + bp, L[8]! + bp];
  }

  // ------------------------------------------------------------------ camera
  override camPath(): Key[] {
    const { dep, arr } = this, y = (i: number) => PANE_Y[i]! + FOCUS, Q = ease.inOutQuart, push = 0.6;
    const k: Key[] = [[0, y(0) + 0.4], [dep[0]!, y(0) - 0.45, sine], [arr[1]!, y(1), ease.inOutCubic]];
    for (let i = 1; i <= 4; i++) { k.push([dep[i]!, y(i) - push, sine]); k.push([arr[i + 1]!, y(i + 1), Q]); }
    // the long dive: ease in, constant speed (the stopwatch is linear in depth), ease out on "seconds"
    const t0 = dep[5]!, t1 = arr[6]!, yA = y(5) - push, yB = y(6);
    k.push([t0, yA, sine], [t0 + 0.9, yA - 7, ease.inQuad], [t1 - 1.0, yB + 7, ease.linear], [t1, yB, ease.outQuad]);
    k.push([dep[6]!, y(6) - push, sine], [arr[7]!, y(7), Q], [dep[7]!, y(7) - push, sine], [arr[8]!, y(8), Q], [dep[8]!, y(8) - push, sine]);
    k.push([this.ctx.end, y(8) + 175, ease.inOutCubic]);
    return k;
  }
  /** the camera settles after every landing: a small damped bounce */
  override camY(t: number) {
    let s = 0;
    for (let i = 1; i < this.arr.length; i++) {
      const d = t - this.arr[i]!;
      if (d > 0 && d < 1.6 && i !== 6) s += (i === 1 ? 0.2 : 0.12) * Math.exp(-d / 0.3) * Math.sin(d * 9.5);
    }
    return keys(t, this.camKeys) + s;
  }
  /** a slow wander sideways, bounded: the glass is never perfectly square to the lens */
  override camOff(t: number): [number, number] {
    return [0.55 * Math.sin(t * 0.23 + 0.8) + 0.25 * Math.sin(t * 0.41 + 2.1), 0.12 * Math.sin(t * 0.17)];
  }
  override paneAlpha(t: number) { return 1 - clamp((t - (this.L[9]! - 0.2)) / 0.8); }
  override rollAt(t: number) {
    const v = (this.camY(t + 0.05) - this.camY(t - 0.05)) / 0.1;
    const kick = t > this.s('any1') ? 0.14 * Math.pow(0.5, (t - this.s('any1')) / 0.16) * Math.cos((t - this.s('any1')) * 22) : 0;
    return -0.0014 * Math.max(-40, Math.min(40, v)) * Math.sin(this.camY(t) * 0.3 + 1) + kick;
  }
  /** the hook hides everything below its own pane until the fall; every pane below is faint through the one above */
  override paneVis(i: number, t: number) {
    if (i === 0) return 1;
    if (i === 1) return pr(t, this.dep[0]! - 0.5, this.dep[0]! + 0.1, ease.linear);
    return pr(t, this.dep[0]! + 0.4, this.dep[0]! + 1.0, ease.linear);
  }
  /** the pane the camera is nearest to */
  focus(t: number) {
    const y = this.camY(t);
    let i = 0;
    for (let k = 0; k < PANE_Y.length; k++) if (Math.abs(y - (PANE_Y[k]! + FOCUS)) < Math.abs(y - (PANE_Y[i]! + FOCUS))) i = k;
    return i;
  }

  override panes_(): PaneDef[] {
    const { L, arr, dep } = this, end = this.ctx.end;
    const fns = [paneHook, paneDesktop, paneCapture, paneBrain, paneGate, paneHands, paneModel, panePrivacy, paneTry];
    const wins: [number, number][] = [
      [0, arr[1]! + 0.1], [arr[1]! - 1.2, dep[1]! + 0.1], [dep[1]! - 0.2, dep[2]! + 0.1], [dep[2]! - 0.2, dep[3]! + 0.1], [dep[3]! - 0.2, dep[4]! + 0.1],
      [dep[4]! - 0.2, dep[5]! + 0.1], [dep[5]! - 0.4, dep[6]! + 0.1], [dep[6]! - 0.2, dep[7]! + 0.1], [dep[7]! - 0.2, end],
    ];
    void L;
    const gains = [0.88, 0.88, 0.92, 1.45, 0.88, 0.88, 1.45, 1.45, 1.45];
    const lensR = [6.5, 2.2, 2.2, 2.2, 2.2, 2.2, 2.2, 2.2, 2.2];
    return PANE_Y.map((y, i) => ({ y, win: wins[i]!, gain: gains[i]!, lensR: lensR[i]!, draw: (c: C, t: number) => fns[i]!(this, c, t) }));
  }

  // ------------------------------------------------------------------ the overlay (screen space)
  override top(c: C, f: Frame) {
    const t = f.t;
    this.hookTop(c, t);
    this.logoReveal(c, t);
    this.slamLayers(c, t);
    this.titles(c, t);
    this.slamAny(c, t);
    this.gaugeLayers(c, t);
    this.diveHud(c, t);
    this.slamFast(c, t);
    this.badges(c, t);
    this.outro(c, t);
    this.midSub(c, t);
    this.captions(c, t);
  }

  /** the small mid-video subscribe reminder: bottom right, once the STOP ACK has landed; it is gone (by ~56.9 s) before the dive's zoom reaches that corner (its cues: sfx_cues.py) */
  midSub(c: C, t: number) {
    const t0 = this.s('eleven', 0.17);
    if (t >= t0) subscribe(c, t, t0, t0 + 1.5, { x: 1632, y: 800, s: 0.42, dark: true });
  }

  /** the glass flash belongs to the descent: none while the camera climbs out through the faded stack (86.9-91.5 s: no pane is visible, r3 motion N13) */
  override flash(t: number) { return t > this.dep[8]! ? 0 : super.flash(t); }

  /** "So where's the AI?": a big dashed outline of the question while the camera falls through the glass */
  hookTop(c: C, t: number) {
    const t0 = this.s('ai', -0.08), t1 = this.L[1]! + 0.35;
    if (t < t0 || t > t1) return;
    const k = ob(pr(t, t0, t0 + 0.3, ease.linear)), a = clamp(k * 1.4) * (1 - pr(t, t1 - 0.4, t1, ease.linear));
    const ps = (0.8 + 0.2 * k) * (1 + 0.025 * clamp((t - t0) / 2));
    c.save(); c.globalAlpha = a; c.translate(W / 2, 600); c.scale(ps, ps);
    const vg = c.createRadialGradient(0, 40, 80, 0, 40, 760); vg.addColorStop(0, 'rgba(3,9,15,0.75)'); vg.addColorStop(1, 'rgba(3,9,15,0)');
    c.fillStyle = vg; c.fillRect(-W / 2, -560, W, 1240);
    c.font = font(DISPW, 400); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillStyle = 'rgba(3,9,15,0.72)'; c.fillText('AI?', 0, 130);
    c.lineWidth = 8; c.strokeStyle = BONE; c.shadowColor = SIG; c.shadowBlur = 50; c.setLineDash([26, 14]); c.lineDashOffset = -t * 70;
    c.strokeText('AI?', 0, 130);
    c.restore();
  }

  /** the logo lands on "DeskDive", then parks above the screen */
  logoReveal(c: C, t: number) {
    const t0 = this.s('deskdive', -0.12), tp = t0 + 1.6, t1 = this.dep[1]! + 0.1;
    if (t < t0 || t > t1 + 0.5) return;
    const big = ob(pr(t, t0, t0 + 0.45, ease.linear)), fly = ease.inOutCubic(clamp((t - tp) / 0.65)), out = 1 - pr(t, t1 - 0.2, t1 + 0.4, ease.linear);
    const h = lerp(168, 46, fly), cy = lerp(520, 150, fly), a = clamp(big * 1.5) * out;
    c.save();
    if (fly < 1) { c.fillStyle = `rgba(3,9,15,${0.93 * (1 - fly) * clamp(big)})`; c.fillRect(0, 0, W, 1080); }
    c.shadowColor = rgb(S.BRAND, 0.8); c.shadowBlur = 40 * (1 - fly);
    S.logo(c, W / 2, cy, 0.85 * h * (0.82 + 0.18 * big), { a, ink: BONE });
    if (fly < 0.02) { c.save(); c.globalAlpha *= a; c.shadowBlur = 0; S.logoSweep(c, W / 2, cy, 0.85 * h * (0.82 + 0.18 * big), pr(t, t0 + 0.85, t0 + 1.5, ease.linear)); c.restore(); }
    c.restore();
    ring(c, t, t0 + 0.05, W / 2 - 150, 520, 360, SIG, 6, 1.0);
    if (fly < 1) lab(c, 'OPEN-SOURCE DESKTOP AGENT · RUST · MIT OR APACHE-2.0', W / 2, cy + 150, 28, MONOB, rgb(BONE, clamp(big) * (1 - fly)), { align: 'center', sp: 4 });
    if (fly < 1) lab(c, '2,948 GITHUB STARS ON 18 DEC · CREATED 15 DEC 2026 · v0.3.0', W / 2, cy + 200, 28, MONOM, rgb(BONE, 0.95 * clamp(big - 0.3) * (1 - fly)), { align: 'center', sp: 3 });
  }

  /** the open loop, planted in the silent beat between "click." and "Layer one": the dive to the capture pane starts under it */
  slamLayers(c: C, t: number) {
    const t0 = this.dep[1]! - 0.1, age = t - t0;
    if (age < 0 || age > 1.35) return;
    const out = 1 - pr(t, t0 + 1.05, t0 + 1.35, ease.linear), dim = clamp(age / 0.15) * out;
    c.save(); c.fillStyle = `rgba(3,9,15,${0.55 * dim})`; c.fillRect(0, 0, W, 1080);
    const line = (s: string, ta: number, y: number, col: string) => {
      const k = ease.outExpo(clamp((t - ta) / 0.18)), a = clamp((t - ta) / 0.05) * out;
      if (a <= 0) return;
      c.save(); c.globalAlpha = a; c.translate(W / 2, y); c.scale(1 + 0.3 * (1 - k), 1 + 0.3 * (1 - k)); c.rotate(-0.015 * (1 - k));
      c.font = font(DISPW, 150); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 44; c.fillText(s, 0, 0);
      c.restore();
    };
    line('FOUR LAYERS.', t0 + 0.02, 500, BONE);
    line('ONE CATCH.', t0 + 0.34, 670, AMBER);
    c.restore();
  }

  override capPlan(): number[][] {
    return [[], [3, 4, 2, 3, 3, 4], [3, 3, 4, 4, 3], [4, 3, 2, 4, 4, 2, 3, 2, 5], [4, 4, 3, 4, 3, 5, 3],
      [4, 3, 3, 4, 4, 2, 4], [3, 4, 4, 2, 5, 3, 3, 4, 2, 2], [3, 2, 3, 4, 3, 2, 4, 3, 3], [], []];
  }

  /** layer title top left: the kicker types on, the name rises letter by letter through a baseline mask while its tracking settles */
  titles(c: C, t: number) {
    for (const key of Object.keys(TITLES)) {
      const i = +key, [kick, name] = TITLES[i]!;
      const a0 = i === 6 ? this.dep[5]! + 0.35 : this.arr[i]! - 0.5, a1 = i === 8 ? this.dep[8]! : this.dep[i]! + 0.1;
      if (t < a0 || t > a1 + 0.45) continue;
      const age = t - a0, out = 1 - pr(t, a1, a1 + 0.35, ease.linear);
      const size = Math.min(92, (92 * 1200) / measure(name, DISPW, 92, 92 * 0.02));
      const n = Math.min(kick.length, Math.floor(age / 0.028));
      c.save(); c.globalAlpha = out;
      lab(c, kick.slice(0, n) + (n < kick.length ? '▌' : ''), 118, 150, 26, MONOB, i === 6 || i === 7 ? AMBER : SIG, { sp: 6 });
      const tr = size * 0.14 * (1 - ease.outCubic(clamp(age / 0.9)));
      c.beginPath(); c.rect(100, 248 - size * 0.9, 1300, size * 0.9 + 14); c.clip();
      c.font = font(DISPW, size); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillStyle = BONE;
      [...name].forEach((ch, j) => {
        const p = clamp((age - 0.08 - j * 0.04) / 0.5), dy = (1 - ease.outExpo(p)) * size * 1.05;
        c.fillText(ch, 112 + measure(name.slice(0, j), DISPW, size, tr) + size * 0.12 * (name.slice(0, j).split(' ').length - 1), 248 + dy);
      });
      c.restore();
    }
  }

  /** "any model" lands above the diagram (outline, so the chips below stay readable) */
  slamAny(c: C, t: number) {
    const t0 = this.s('any1', -0.05), age = t - t0;
    if (age < 0 || age > 1.4) return;
    const k = ease.outExpo(clamp(age / 0.16)), a = clamp(age / 0.04) * (1 - pr(t, t0 + 1.0, t0 + 1.4, ease.linear));
    c.save(); c.globalAlpha = a; c.translate(W / 2, 400); c.rotate(-0.03); c.scale(1 + 0.4 * (1 - k), 1 + 0.4 * (1 - k));
    c.font = font(DISPW, 176); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillStyle = rgb(BONE, 0.9); c.shadowColor = SIG; c.shadowBlur = 50; c.fillText('ANY MODEL', 0, 0);
    c.shadowBlur = 0; c.strokeStyle = SIG; c.lineWidth = 5; c.strokeText('ANY MODEL', 0, 0);
    c.restore();
    c.save(); c.globalAlpha = a * pr(t, t0 + 0.2, t0 + 0.5, ease.linear);
    lab(c, 'AS THE README PUTS IT', W / 2, 452, 26, MONOB, EMBER, { align: 'center', sp: 6 });
    c.restore();
  }

  /** the depth gauge counts the four layers only */
  gaugeLayers(c: C, t: number) {
    const a = win(t, this.arr[2]! - 0.7, this.dep[5]! - 0.1, 0.5, 0.4);
    if (a <= 0) return;
    const i = this.focus(t);
    this.gauge(c, t, i >= 2 && i <= 5 ? `L${i - 1}` : '', a);
  }

  /** the model's wait as a dive: depth = time. A stopwatch in fixed-width digits runs to 1,358.83 ms while the ruler turns into a to-scale millisecond ruler. */
  diveK(t: number) {
    const y = this.camY(t), yA = PANE_Y[5]! + FOCUS - 0.9, yB = PANE_Y[6]! + FOCUS;
    if (t < this.dep[5]! || t > this.arr[6]! + 1.2) return 0;
    return clamp((yA - y) / (yA - yB));
  }
  diveHud(c: C, t: number) {
    const k = this.diveK(t), t0 = this.dep[5]!, t1 = this.arr[6]!;
    if (t < t0 || t > t1 + 1.0) return;
    const a = pr(t, t0 + 0.5, t0 + 0.95, ease.linear) * (1 - pr(t, t1 + 0.45, t1 + 0.8, ease.linear));
    if (a <= 0.01) return;
    const ms = 1358.83 * k;
    c.save(); c.globalAlpha = a;
    // sonar pings from the camera
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.7 + i / 3) % 1, r = 90 + ph * 640;
      c.strokeStyle = rgb(SIG, 0.26 * (1 - ph)); c.lineWidth = 3; c.beginPath(); c.ellipse(W / 2, 600, r * 1.5, r * 0.62, 0, 0, TAU); c.stroke();
    }
    c.shadowColor = AMBER; c.shadowBlur = 40;
    const txtMs = (k >= 0.999 ? 1358.83 : ms).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const w = tabular(c, txtMs, W / 2 - 80, 590, 190, DISPW, k > 0.985 ? AMBER : BONE, 'center');
    c.shadowBlur = 0; c.font = font(DISPW, 68); c.fillStyle = AMBER; c.textAlign = 'left'; c.fillText('ms', W / 2 - 80 + w / 2 + 22, 590);
    lab(c, 'WAITING FOR THE MODEL', W / 2, 660, 28, MONOB, rgb(BONE, 1), { align: 'center', sp: 8 });
    lab(c, `SLOW MOTION · DEPTH = TIME · ABOUT ${Math.round((t1 - t0) / 1.359)}x`, W / 2, 706, 24, MONOM, rgb(AMBER, 1), { align: 'center', sp: 4 });
    // the ruler to scale: 0 .. 1,358.83 ms; the three local numbers share the first few pixels
    const x = 66, y0 = 330, y1 = 800;
    c.strokeStyle = rgb(ASH, 0.7); c.lineWidth = 2; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke();
    for (let i = 0; i <= 10; i++) { const yy = lerp(y0, y1, i / 10); c.beginPath(); c.moveTo(x, yy); c.lineTo(x + (i % 5 === 0 ? 24 : 13), yy); c.stroke(); }
    const marks: [string, number, number][] = [['5.74 CAPTURE', 5.74, 0], ['10.74 STOP ACK', 10.74, 40], ['49.32 CONTROL STEP', 49.32, 80]];
    const kl = pr(t, this.s('local6', -0.3), this.s('local6', 0.3), ease.linear);
    for (const [s, v, off] of marks) {
      const yy = lerp(y0, y1, v / 1358.83);
      c.strokeStyle = SIG; c.lineWidth = 3; c.beginPath(); c.moveTo(x, yy); c.lineTo(x + 34, yy); c.stroke();
      if (kl > 0) { c.save(); c.globalAlpha *= kl; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + 34, yy); c.lineTo(x + 70, y0 + 16 + off); c.stroke(); lab(c, s, x + 78, y0 + 24 + off, 24, MONOB, SIG, { sp: 1 }); c.restore(); }
    }
    lab(c, '1,358.83', x + 42, y1 + 8, 24, MONOB, AMBER, { sp: 1 });
    const my = lerp(y0, y1, k);
    c.fillStyle = AMBER; c.shadowColor = AMBER; c.shadowBlur = 18;
    c.beginPath(); c.moveTo(x - 3, my); c.lineTo(x - 26, my - 13); c.lineTo(x - 26, my + 13); c.closePath(); c.fill(); c.shadowBlur = 0;
    lab(c, 'MS', x - 26, y0 - 22, 20, MONOM, rgb(ASH, 1), { sp: 3 });
    // "Those speeds are local": the three numbers to remember, big, popped in one after the other
    ['5.74 ms · CAPTURE', '10–15 ms · CLICKS', '10.74 ms · STOP ACK'].forEach((s, i) => {
      const k = ob(pr(t, this.s('local6', -0.1) + i * 0.15, this.s('local6', -0.1) + i * 0.15 + 0.35, ease.linear)) * (1 - pr(t, t1 - 0.6, t1 - 0.2, ease.linear));
      if (k > 0) chip(c, s, [815, 1185, 1574][i]!, 300, { size: 26, line: rgb(SIG, 0.9), col: BONE, fill: 'rgba(3,9,15,0.85)', a: clamp(k), s: 0.9 + 0.1 * clamp(k) });
    });
    c.restore();
  }

  /** "Fast hands, slow brain.": the through-line, over the model's chart */
  slamFast(c: C, t: number) {
    const t0 = this.s('fast', -0.05), t1 = this.dep[6]! + 0.75, age = t - t0;
    if (age < 0 || t > t1 + 0.5) return;
    const out = 1 - pr(t, t1, t1 + 0.5, ease.linear), dim = clamp(age / 0.2) * out;
    c.save(); c.fillStyle = `rgba(3,9,15,${0.62 * dim})`; c.fillRect(0, 0, W, 1080);
    const line = (s: string, ta: number, y: number, col: string, size: number) => {
      const k = ease.outExpo(clamp((t - ta) / 0.2)), a = clamp((t - ta) / 0.05) * out;
      if (a <= 0) return;
      c.save(); c.globalAlpha = a; c.translate(W / 2, y); c.scale(1 + 0.35 * (1 - k), 1 + 0.35 * (1 - k)); c.rotate(-0.02 * (1 - k));
      c.font = font(DISPW, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 48; c.fillText(s, 0, 0);
      c.restore();
    };
    line('FAST HANDS,', t0 + 0.05, 500, BONE, 190);
    line('SLOW BRAIN.', this.s('slow', -0.04), 700, AMBER, 190);
    c.restore();
  }

  /** the tag top right: what kind of picture this is */
  badges(c: C, t: number) {
    const { arr, dep } = this;
    const items: [string, number, number, string][] = [
      [REC, 0.2, dep[1]! + 0.2, SIG], [BENCH, arr[2]! - 0.4, dep[2]! + 0.1, SIG], [ILL, arr[3]! - 0.4, dep[3]! + 0.1, BONE], [REC, arr[4]! - 0.4, dep[4]! + 0.1, SIG],
      [REC, arr[5]! - 0.4, dep[5]! + 0.1, SIG], [NUMS, dep[5]! + 0.3, dep[6]! + 0.1, AMBER], [ILL, arr[7]! - 0.4, dep[7]! + 0.1, BONE], [ILL, arr[8]! - 0.4, dep[8]! + 0.2, BONE],
    ];
    for (const [s, a, b, col] of items) this.badge(c, s, win(t, a, b, 0.25, 0.25), col);
  }

  /** the surfacing: the logo, "you bring the brain", the address, the subscribe card */
  outro(c: C, t: number) {
    const t0 = this.L[9]!, a = pr(t, t0 + 0.5, t0 + 1.3, ease.linear);
    if (a > 0) {
      // the block leans in by 3 % over the whole card (it used to sit still for 7 s)
      const push = 1 + 0.03 * clamp((t - (t0 + 0.5)) / (this.ctx.end - t0 - 0.5));
      c.save(); c.globalAlpha = a; c.translate(W / 2, 440); c.scale(push, push); c.translate(-W / 2, -440);
      c.shadowColor = rgb(S.BRAND, 0.7); c.shadowBlur = 36;
      S.logo(c, W / 2, 282, 170, { ink: BONE });
      c.shadowBlur = 0;
      S.logoSweep(c, W / 2, 282, 170, pr(t, this.s('bring9', -0.15), this.s('bring9', 0.6), ease.linear));
      const kb = ob(pr(t, this.s('brain9', -0.1), this.s('brain9', 0.35), ease.linear));
      if (kb > 0) {
        c.save(); c.globalAlpha *= clamp(kb); c.translate(W / 2, 470); c.scale(0.9 + 0.1 * clamp(kb), 0.9 + 0.1 * clamp(kb));
        c.font = font(DISPW, 78); c.textAlign = 'center'; c.fillStyle = SIG; c.shadowColor = SIG; c.shadowBlur = 36; c.fillText('YOU BRING THE BRAIN', 0, 0); c.restore();
      }
      lab(c, 'GITHUB.COM/LYMVISTA/DESKDIVE', W / 2, 568, 42, MONOB, BONE, { align: 'center', sp: 4 });
      lab(c, 'ABOUT 17 MB · V0.3.0 LINUX BINARY', W / 2, 626, 28, MONOM, rgb(EMBER, 1), { align: 'center', sp: 4 });
      lab(c, 'FREE · OPEN SOURCE · MIT OR APACHE-2.0', W / 2, 668, 28, MONOM, rgb(EMBER, 1), { align: 'center', sp: 4 });
      c.restore();
    }
    const ts = this.s('subscribe', -0.1);
    if (t >= ts) subscribe(c, t, ts, this.ctx.end + 1, { x: W / 2, y: 800, s: 1.0, dark: true });
  }

  override postX(f: Frame): PostOverrides {
    const t = f.t;
    const pk = (t0: number, hl: number) => (t > t0 ? Math.pow(0.5, (t - t0) / hl) : 0);
    const bell = (t0: number, t1: number) => { const u = (t - t0) / (t1 - t0); return u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0; };
    const n17 = pk(this.s('n17', 0.2), 0.12), any1 = pk(this.s('any1'), 0.12), logo = pk(this.s('deskdive', -0.12), 0.14);
    const eleven = pk(this.s('eleven', -0.35), 0.1), fast = pk(this.s('fast', -0.05), 0.12), slow = pk(this.s('slow', -0.04), 0.14), skip = pk(this.s('skip', 0.12), 0.1);
    const fall = bell(this.dep[0]!, this.arr[1]!), dive = bell(this.dep[5]!, this.arr[6]!);
    const sh = 10 * eleven + 9 * slow, ph = t * 71;
    return {
      zoom: 1 + 0.05 * n17 + 0.05 * any1 + 0.06 * eleven + 0.04 * fast + 0.07 * slow + 0.035 * logo + 0.03 * skip + 0.04 * fall,
      flash: 0.12 * n17 + 0.12 * any1 + 0.12 * eleven + 0.1 * fast + 0.2 * slow + 0.1 * logo + 0.08 * skip,
      ca: 0.7 + 4 * n17 + 4 * any1 + 6 * eleven + 3 * fast + 5 * slow + 2 * logo + 2.5 * fall + 1.5 * dive,
      shake: [sh * Math.sin(ph), sh * Math.cos(ph * 1.3)],
    };
  }
}
