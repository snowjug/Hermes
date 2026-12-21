// The Rattle Short (theme `thermal`): the RECEIPTS of one call. A thermal printer across the middle of the frame feeds a ticket UPWARD out of its slot into the top panel, line by line, as the
// voice says it; at every beat of the story the ticket is TORN OFF (yanked up and away) and the next one starts printing (timeline: rcp_time.ts); the lower area carries the label-tape captions and
// the printer's rating plate (the tool badge). The ONE input is the call v.at(7) on a list of three items: BEFORE (a typical run-time check: ILLUSTRATION) it crashes, AFTER (the README's Vec::at:
// CONSTRUCTED EXAMPLE) the caller cannot prove 7 < 3 and the build is refused; then at(2) goes through. The last ticket is the start of the first one: the loop.
//   0.0   the top of a receipt is already out (a counter: RUN-TIME BOUNDS CHECKS 1); the headline is typed as the voice says it, the 1 is struck, rolls to 0 and is stamped MOVED
//   code  the README's Vec::at printed line by line, the marker: no bounds check
//   A/B   the same input twice: the pointer runs off the list (CRASHED) / the gate stops it (BUILD REFUSED); the proof zone is green
//   proof the licence and the stars, ringed in red marker (text and shapes only: no logo), the catch from the README, the answer v.at(2): PROOF
import type * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage, CpuLayer } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { makeTimes, type Times, type Pose, type Shot } from '@ep/rcp_time';
import { Receipt } from '@ep/receipt';
import { Rig } from '@ep/rig';
import { Tape } from '@ep/caps';
import { PAPER_W, WIN_H, SCX, clamp, lerp, ease, TAU, noise1, decay } from '@ep/look';

interface Hit { t: number; z: number; f: number; s: number; fh: number }

const FLY = 0.50;                                  // how long a torn-off ticket takes to leave the frame
const SHUTTER = 0.5;                               // the render's shutter (a fraction of the frame step): the time one sub-frame covers is f.dt x SHUTTER
/** the half-frame instant nearest t: a frame's shutter window (+-8.3 ms) never straddles it, so a cut never blends two camera poses into a double image */
const snapCut = (t: number) => (Math.round(t * 30 - 0.5 - 1e-6) + 0.5) / 30;
const SUBK = 1.3;                                  // the subscribe card runs 1.3x faster than its kit timing so that its click and bell fit before the loop
const FLOOD = {
  red: { tint: [1.55, 0.2, 0.17] as [number, number, number], hold: 0.12, fall: 0.3, max: 0.55 },
  dark: { tint: [0.1, 0.1, 0.11] as [number, number, number], hold: 0.1, fall: 0.14, max: 1.0 },
  green: { tint: [0.16, 0.8, 0.5] as [number, number, number], hold: 0.14, fall: 0.55, max: 0.9 },
};

export default class RattleShort extends Stage {
  tm!: Times;
  rcp!: Receipt;
  rig!: Rig;
  tape!: Tape;
  paperL = new CpuLayer(PAPER_W, WIN_H, 1.5);
  flyL = new CpuLayer(PAPER_W, WIN_H, 1.25);
  E = 0;
  hits: Hit[] = [];
  private lastDt = 0;
  /** the instants the picture cuts (ticket k becomes the current ticket at cutT[k]) and the camera shots, both snapped to half-frame instants */
  private cutT: number[] = [];
  private shots: Shot[] = [];

  build() {
    this.E = this.ctx.end;
    this.tm = makeTimes(this.ctx.lyrics.lines, this.ctx.audio.beats, this.E);
    this.rcp = new Receipt(this.tm);
    this.rig = new Rig(this.paperL.texture);
    this.tape = new Tape(this.ctx.lyrics.lines, this.E);
    const T = this.tm.T;
    this.cutT = this.tm.tickets.map((tk) => (tk.k === 0 ? -1e9 : snapCut(tk.t0)));
    const sh = this.tm.shots;
    this.shots = sh.map((s, i) => ({ ...s, t0: i === 0 ? s.t0 : snapCut(s.t0), t1: i === sh.length - 1 ? s.t1 : snapCut(sh[i + 1]!.t0) }));
    // the hits start at their own instants (a stamp and its slam must coincide); only the CUTS (tickets, shots) sit on half-frame instants
    const K = (t: number, z: number, f = 0, s = 0, fh = 0.06) => this.hits.push({ t, z, f, s, fh });
    K(T.moved!, 0.012, 0.03, 3); K(T.crash!, 0.07, 0.09, 10); K(T.gateHit!, 0.05, 0.04, 9); K(T.refused!, 0.07, 0.09, 11); K(T.proof!, 0.06, 0.06, 7);
    K(T.boxProd!, 0.03, 0.04, 8); K(T.starsUp1!, 0.012, 0.02, 3);
    for (const tr of this.tm.tears) K(tr, 0.018, 0.03, 6, 0.1);                 // a softer, longer flash: a tear must not strobe
  }

  // ------------------------------------------------------------------ the camera
  poseAt(t: number): Pose {
    const sh = this.shots.find((s) => t >= s.t0 && t < s.t1) ?? this.shots[this.shots.length - 1]!;
    const u = ease.outQuad(clamp((t - sh.t0) / Math.max(0.01, sh.t1 - sh.t0)));          // a shot starts moving and settles: no constant-speed drift into the next cut
    const w = TAU / this.E;
    return {
      yaw: lerp(sh.a.yaw, sh.b.yaw, u) + 0.006 * Math.sin(3 * w * t + 0.4),
      pitch: lerp(sh.a.pitch, sh.b.pitch, u) + 0.004 * Math.sin(4 * w * t + 1.1),
      roll: lerp(sh.a.roll, sh.b.roll, u) + 0.003 * Math.sin(5 * w * t + 2.0),
      dolly: lerp(sh.a.dolly, sh.b.dolly, u) + 12 * Math.sin(2 * w * t),
    };
  }
  hitSum(t: number) {
    let z = 0, f = 0, sx = 0, sy = 0;
    for (const k of this.hits) {
      const d = t - k.t;
      if (d <= 0 || d > 1.0) continue;
      z += k.z * Math.pow(0.5, d / 0.13);
      f += k.f * Math.pow(0.5, d / k.fh);
      if (k.s) { const a = k.s * Math.pow(0.5, d / 0.1); sx += a * noise1(t * 60, 3); sy += a * noise1(t * 57, 4); }
    }
    return { z, f, sx, sy };
  }
  /** the colour the whole picture slams to on the big beats (the strongest flood alive at t) */
  flood(t: number): { tint: [number, number, number]; k: number } {
    let best: { tint: [number, number, number]; k: number } = { tint: [1, 1, 1], k: 0 };
    for (const fl of this.tm.floods) {
      const d = t - fl.t, F = FLOOD[fl.kind];
      if (d < 0 || d > F.hold + F.fall) continue;
      const k = F.max * Math.pow(clamp(1 - Math.max(0, d - F.hold) / F.fall), 1.6);
      if (k > best.k) best = { tint: F.tint, k };
    }
    return best;
  }

  /** the colour of the room's light for the beat (a slow wash on the wall behind the ticket): red for the problem tickets, green for the answer; both 0 at the loop seam */
  ambient(t: number): { hot: number; green: number } {
    const T = this.tm.T;
    const ramp = (a: number, b: number, k = 0.3) => clamp((t - a) / k) * clamp((b - t) / k);
    const beat = 0.5 + 0.5 * Math.sin(TAU * (t - T.crash!) / 0.4 - Math.PI / 2);          // the room's light breathes on the beat after the crash
    return {
      hot: 0.55 * ramp(T.tr3!, T.tr4!) + 0.12 * beat * ramp(T.crash!, T.tr4!, 0.2) + 0.4 * ramp(T.tr4!, T.tr5!) + 0.5 * ramp(T.tr9!, T.tr10!),
      green: 0.85 * ramp(T.tr10!, T.tr11!, 0.4),
    };
  }

  /** the rating plate is dimmed (x0.72) except during the proof beat (licence, who, stars: it repeats those facts); its licence/stars block lights up for 0.4 s as each marker ring starts to close */
  plateLight(t: number): { l: number; r: number } {
    const T = this.tm.T;
    const inBeat = clamp((t - T.tr5!) / 0.3) * clamp((T.tr8! - t) / 0.3);
    const pulse = (t0: number) => clamp(1 - Math.abs(t - (t0 + 0.15)) / 0.25);
    const l = lerp(0.72, 1.0, inBeat);
    return { l, r: l + 0.32 * Math.max(pulse(T.ringLic!), pulse(T.ringStars!)) };
  }

  // ------------------------------------------------------------------ the picture
  override bg() { /* the rig draws the wall, the counter, the printer and the paper */ }
  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, tm = this.tm, T = tm.T;
    let k = 0;
    for (let i = 1; i < this.cutT.length; i++) if (t >= this.cutT[i]!) k = i;
    const tcut = this.cutT[k]!;
    this.paperL.clear();
    const L = this.rcp.draw(this.paperL.ctx, t, k);
    this.paperL.upload();
    let fly: { tex: THREE.Texture; L: number; u: number; du: number; side: number } | undefined;
    if (k > 0 && t - tcut < FLY) {
      this.flyL.clear();
      const Lf = this.rcp.draw(this.flyL.ctx, t, k - 1, true);
      this.flyL.upload();
      // the time one sub-frame covers (the first sub-frame after a seek has dt 0: it takes the last known step)
      if (f.dt > 0) this.lastDt = f.dt;
      const win = (f.dt > 0 ? f.dt : this.lastDt || 1 / 90) * SHUTTER;
      fly = { tex: this.flyL.texture, L: Lf, u: (t - tcut) / FLY, du: win / FLY, side: k % 2 === 1 ? 1 : -1 };
    }
    // the paper shivers on every stamp: (distance above the slot, age, amplitude) of the newest impacts on this ticket
    const kicks = this.rcp.kicks.filter((q) => q.k === k && t >= q.t && t - q.t < 0.8).sort((a, b) => b.t - a.t).slice(0, 6).map((q) => ({ d: L - q.p, age: t - q.t, amp: q.amp }));
    const dt = 0.02, speed = Math.abs(tm.L(t + dt) - tm.L(t - dt)) / (2 * dt);
    const printing = clamp(speed / 420);
    const crashed = t >= T.crash! && t < T.crash! + 1.7, refused = t >= T.refused! && t < T.refused! + 1.3, proved = t >= T.proof! && t < T.proof! + 1.6;
    const blink = Math.floor(t * 7) % 2 === 0 ? 1 : 0.25;
    let led: [number, number, number] = [0.04, 0.42, 0.26];
    if (printing > 0.05) led = [1.7 * printing + 0.3, 0.8 * printing + 0.2, 0.15];
    if (crashed || refused) led = [2.2 * blink, 0.12 * blink, 0.05];
    if (proved) led = [0.25, 1.9, 0.9];
    const hot = Math.min(1, 0.95 * decay(t, T.crash!, 0.7) * (t >= T.crash! ? 1 : 0) + 0.7 * decay(t, T.refused!, 0.6) * (t >= T.refused! ? 1 : 0));
    const h = this.hitSum(t);
    this.rig.update(this.ctx.renderer, out, {
      t, pose: this.poseAt(t), shake: [h.sx * 0.6, h.sy * 0.6], inkTex: this.paperL.texture, L, kicks, jit: 1.6 * printing, glow: printing, hot, led,
      lean: 0.9, curl: 1.0, sway: 1.0, fly, flood: this.flood(t), amb: this.ambient(t), plate: this.plateLight(t), loop: this.E, pulse: Math.pow(0.5 + 0.5 * Math.cos(TAU * f.beatPhase), 3),
    });
  }

  // ------------------------------------------------------------------ captions and the subscribe card (flat, on top)
  override top(c: CanvasRenderingContext2D, f: Frame) {
    const t = f.t, T = this.tm.T;
    this.tape.draw(c, t, SCX, 1460);
    if (t >= T.sub0!) subscribe(c, T.sub0! + (t - T.sub0!) * SUBK, T.sub0!, T.sub0! + (T.sub1! - T.sub0!) * SUBK, { x: SCX, y: 330, s: 0.92, dark: false });
  }

  override post(f: Frame): PostOverrides {
    const k = this.hitSum(f.t);
    return { bloom: 0.22, bloomThreshold: 1.0, bloomKnee: 0.4, bloomRadius: 0.7, vignette: 0.36, grain: 0.05, halation: 0.05, ca: 0.5, zoom: 1 + k.z, flash: k.f, shake: [k.sx, k.sy] };
  }
}
