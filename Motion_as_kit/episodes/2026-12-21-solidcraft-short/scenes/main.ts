// The SolidCraft Short (theme `stencil`): a WORK ORDER worked off panel by panel. ONE plate, Canvas2D only (every texture is baked once). The top panel shows one panel at a time; every panel swap is a cut
// (tl.ts: a colour flood, a plate that drops, a hazard-stripe wipe, venetian slats) so a new visual lands every ~1-3 s; the lower ~40 % is the ink caption slab (word-by-word caps, the keyword on a hazard-yellow
// pill, a badge). The last second REWINDS the build, so the last frame is the first frame (the empty iso grid): a loop.
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { makeTimes, type Times, type SceneRef } from '@ep/tl';
import { FW, FH, PANEL_H, STRIPE_H, SCX, SCHEMES, INK, YEL, BONE, clamp, ease, lerp, decay, type Ctx } from '@ep/look';
import { canvas, ctx2, hazard } from '@ep/art';
import { Caps, drawChunks, drawSeries } from '@ep/caps';
import { composite } from '@ep/cuts';
import { illusTag, ratchet, type Env } from '@ep/s_common';
import { drawHook, drawName } from '@ep/s_hook';
import { drawGithub, drawStars, drawTicket } from '@ep/s_proof';
import { drawBuild, drawTimeline, drawDialog, drawRebuild, drawCatch1, drawCatch2, drawCta } from '@ep/s_build';

const SUBK = 1.3;                                  // the subscribe card runs 1.3x faster than its kit timing so that its click and bell fit before the rewind
const PUSH = 0.03, PIVOT_X = 476, PIVOT_Y = 640;
const PUSH_BY: Record<string, number> = { github: 0.06 };   // the repo card pushes in 6 % over its 2.5 s (something moves all the time in the proof run)
const PUSHED = new Set(['name', 'github', 'stars', 'ticket', 'timeline', 'dialog', 'catch1', 'catch2']);
const LOOP_PRE = 0.3;                              // the last 0.30 s show the first 0.30 s of the hook (t - E: its rows are struck before frame 0): the last frame is frame 0 minus one frame
const HOOK_REF: SceneRef = { scene: 'hook', scheme: 'ink' };

// the tags say what each panel really is: REDRAWN (the project's own screen or text, drawn again in our type: the dialog, the README card), BASED ON (our diagram or our model of the case, from the project's demo), OUR TITLE CARD / OUR GRAPHIC (ours, with the source of the words or the count), or the project's own words
const TAGS: Record<string, string> = {
  hook: "BASED ON THE PROJECT'S DEMO", name: 'OUR TITLE CARD, README TAGLINE', github: 'REDRAWN FROM ITS GITHUB README', stars: 'OUR GRAPHIC, COUNT FROM GITHUB', ticket: "BASED ON THE PROJECT'S DEMO",
  build: "BASED ON THE PROJECT'S DEMO", timeline: "BASED ON THE PROJECT'S DEMO", dialog: "REDRAWN FROM THE PROJECT'S DEMO", rebuild: "BASED ON THE PROJECT'S DEMO",
  catch1: "QUOTES FROM THE PROJECT'S DOCS", catch2: 'QUOTES FROM ITS DISCLAIMER.MD', cta: "BASED ON THE PROJECT'S DEMO",
};

export default class SolidcraftShort extends Stage {
  tm!: Times;
  caps!: Caps;
  layA!: HTMLCanvasElement;
  layB!: HTMLCanvasElement;
  cA!: Ctx;
  cB!: Ctx;
  stripe!: HTMLCanvasElement;

  build() {
    this.tm = makeTimes(this.ctx.lyrics.lines, this.ctx.audio.beats, this.ctx.end);
    this.caps = new Caps(this.ctx.lyrics.lines, this.ctx.end, this.tm.T.series0! - 0.051);
    this.layA = canvas(FW, PANEL_H); this.layB = canvas(FW, PANEL_H);
    this.cA = ctx2(this.layA); this.cB = ctx2(this.layB);
  }

  private scene(c: Ctx, ref: SceneRef, t: number) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    // a slow push on the still-life panels (the pivot is the middle of the content box: the margins stay >= 40 px at the end of a panel)
    if (PUSHED.has(ref.scene)) {
      const k = (PUSH_BY[ref.scene] ?? PUSH) * ease.outQuad(clamp((t - this.sceneStart(ref, t)) / 2.6));
      if (k > 0) { c.translate(PIVOT_X, PIVOT_Y); c.scale(1 + k, 1 + k); c.translate(-PIVOT_X, -PIVOT_Y); }
    }
    const env: Env = { tm: this.tm, t, S: SCHEMES[ref.scheme], ref };
    switch (ref.scene) {
      case 'hook': drawHook(c, env); break;
      case 'name': drawName(c, env); break;
      case 'github': drawGithub(c, env); break;
      case 'stars': drawStars(c, env); break;
      case 'ticket': drawTicket(c, env); break;
      case 'build': drawBuild(c, env); break;
      case 'timeline': drawTimeline(c, env); break;
      case 'dialog': drawDialog(c, env); break;
      case 'rebuild': drawRebuild(c, env); break;
      case 'catch1': drawCatch1(c, env); break;
      case 'catch2': drawCatch2(c, env); break;
      case 'cta': drawCta(c, env); break;
    }
    c.restore();
  }

  /** the instant the scene of `ref` was entered (the last cut into it from another scene up to t; 0 for the first) */
  private sceneStart(ref: SceneRef, t: number) {
    let t0 = 0;
    for (const x of this.tm.cuts) if (x.kind !== 'dim' && x.tb <= t && x.to.scene === ref.scene && x.from.scene !== ref.scene) t0 = x.tb;
    return t0;
  }

  /** the scene whose tag is shown at t (the new one once a cut is half way) */
  private current(t: number): SceneRef {
    const cuts = this.tm.cuts.filter((x) => x.kind !== 'dim');
    let idx = -1;
    cuts.forEach((x, i) => { if (t >= x.tb + x.td * 0.5) idx = i; });
    return idx < 0 ? cuts[0]!.from : cuts[idx]!.to;
  }

  /** the top panel at t: the scene of the last cut, or the cut in progress */
  private panel(c: Ctx, t: number) {
    if (t >= this.tm.E - LOOP_PRE) { this.scene(c, HOOK_REF, t - this.tm.E); return; }      // the pre-roll of frame 0: the loop is a seam
    const cuts = this.tm.cuts.filter((x) => x.kind !== 'dim');
    let idx = -1;
    cuts.forEach((x, i) => { if (t >= x.tb) idx = i; });
    if (idx < 0) { this.scene(c, cuts[0]!.from, t); return; }
    const cut = cuts[idx]!, u = (t - cut.tb) / cut.td;
    if (u >= 1) { this.scene(c, cut.to, t); return; }
    this.cA.clearRect(0, 0, FW, PANEL_H); this.cB.clearRect(0, 0, FW, PANEL_H);
    this.scene(this.cA, cut.from, t);
    this.scene(this.cB, cut.to, t);
    composite(c, cut, clamp(u), this.layA, this.layB);
  }

  override draw(c: CanvasRenderingContext2D, f: Frame) {
    const t = f.t, T = this.tm.T;
    c.fillStyle = INK; c.fillRect(0, 0, FW, FH);
    this.panel(c, t);
    // the answer drop (29.588): the picture hits with the music (a 2-frame paper flash; the part and the question jump in drawCta)
    const hit = t >= T.ctaHit! ? decay(t, T.ctaHit!, 0.09) : 0;
    if (hit > 0.03) { c.fillStyle = BONE; c.globalAlpha = 0.26 * hit; c.fillRect(0, 0, FW, PANEL_H - STRIPE_H); c.globalAlpha = 1; }
    // the hazard-stripe divider between the panel and the slab: it ratchets one stripe per beat, so every hold has a pulse. 53 beats do not fill the file, so over the last 1.5 s it slides a little further
    // (29 px): the last frame then has the stripes in the phase of frame 0 and the wrap shows no jump in the divider
    hazard(c, 0, PANEL_H - STRIPE_H, FW, STRIPE_H, 30, YEL, INK, ratchet(t, 30, this.tm.P) + this.seamSlide(t));
    c.fillStyle = INK; c.fillRect(0, PANEL_H - STRIPE_H - 3, FW, 3);
    // the panel is veiled in paper behind the subscribe card, but only on a feathered band across the card (y 540..760, 60 px feather): the question keeps its full contrast and the part below keeps its colour and its orbit
    const dim = clamp((t - (T.sub0! - 0.1)) / 0.2) * (1 - clamp((t - T.undim!) / 0.2));
    if (dim > 0) {
      const va = 0.42 * dim, g = c.createLinearGradient(0, 480, 0, 820);
      g.addColorStop(0, 'rgba(244,241,230,0)'); g.addColorStop(60 / 340, `rgba(244,241,230,${va})`); g.addColorStop(280 / 340, `rgba(244,241,230,${va})`); g.addColorStop(1, 'rgba(244,241,230,0)');
      c.fillStyle = g; c.fillRect(0, 480, FW, 340);
    }
    // the persistent tag: ILLUSTRATION + what is recreated (drawn after the veil: it stays at full opacity). It follows the frame grid, so every sub-sample of a frame shows the same tag
    illusTag(c, TAGS[this.current(Math.round(t * 30) / 30).scene] ?? TAGS.hook!);
    if (t >= T.sub0! && t < T.sub1! + 0.5) subscribe(c, T.sub0! + (t - T.sub0!) * SUBK, T.sub0!, T.sub0! + (T.sub1! - T.sub0!) * SUBK, { x: SCX, y: 640, s: 0.92, dark: true });
    this.caps.slab(c);
    drawChunks(c, this.caps, t);
    drawSeries(c, t, T.series0!, T.seriesB!, T.series1!);
  }

  /** the extra phase (px) of the divider's stripes: 0 until E - 1.5 s, then it eases to the amount that puts the stripes of the last frame in the phase of frame 0 (modulo the 60 px period of 30 px stripes) */
  private seamSlide(t: number): number {
    const E = this.tm.E, P = this.tm.P, tLast = (Math.round(E * 30) - 1) / 30, t0 = E - 1.5;
    const d = (((ratchet(0, 30, P) - ratchet(tLast, 30, P)) % 60) + 60) % 60;
    return d * ease.inOutQuad(clamp((t - t0) / (tLast - t0)));
  }

  /** how dark the top panel is at t: 0 on a yellow or bone panel, 1 on ink or slate, blended through a cut. The light pack of the post stack (vignette, halation) is only on the dark panels: the poster colours stay clean */
  private darkAt(t: number): number {
    const dk = (r: SceneRef) => (SCHEMES[r.scheme].dark ? 1 : 0);
    if (t >= this.tm.E - LOOP_PRE) return 1;
    const cuts = this.tm.cuts.filter((x) => x.kind !== 'dim');
    let idx = -1;
    cuts.forEach((x, i) => { if (t >= x.tb) idx = i; });
    if (idx < 0) return dk(cuts[0]!.from);
    const cut = cuts[idx]!;
    return lerp(dk(cut.from), dk(cut.to), ease.inOutQuad(clamp((t - cut.tb) / cut.td)));
  }

  override post(f: Frame): PostOverrides {
    const d = this.darkAt(f.t);
    return { bloom: 0, bloomThreshold: 0.6, halation: 0.06 * d, ca: 0, vignette: 0.2 * d, grain: 0.022 };
  }
}
