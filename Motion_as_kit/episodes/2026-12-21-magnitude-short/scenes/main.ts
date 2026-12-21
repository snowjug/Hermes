// The Magnitude Short (theme `broadsheet`): a bold newspaper EXTRA. ONE plate, Canvas2D only (every texture is baked once). The top panel shows one page at a time; every page swap is a cut
// (tl.ts: an ink blot, a tear-off, a push, a colour flood) so a new visual lands every ~2-3 s; the lower ~40 % is the black caption slab (word-by-word caps, the keyword on a highlighter pill, a
// small badge). The last frame is the first frame (the front page, "A 4" struck, the caret blinking): a loop.
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { makeTimes, type Times, type SceneRef } from '@ep/tl';
import { FW, PANEL_H, SCX, INK, clamp, ease, type Ctx } from '@ep/look';
import { canvas, ctx2 } from '@ep/art';
import { Caps, drawChunks } from '@ep/caps';
import { composite } from '@ep/cuts';
import { schemeOf, type Env } from '@ep/pg_common';
import { drawFront, drawPain } from '@ep/pg_front';
import { drawClip } from '@ep/pg_clip';
import { drawCells } from '@ep/pg_cells';
import { drawReceipt, drawSpeed, drawMachine, drawCatch, drawSlow } from '@ep/pg_rec';

const SUBK = 1.3;                                  // the subscribe card runs 1.3x faster than its kit timing so that its click and bell fit before the loop
// the camera of a page (every page but the clipping, which has its own, and the returning front page, which is still so that the last frame equals frame 0): a push that is fastest at its start,
// a slow sway, and (the 77 page) a pull-back after the number lands, (the grid) a small punch on every token. The pivot is the centre of the content box (x 476), so that the left margin (52 px)
// stays >= 39 px from the frame edge at the end of a page and the bottom tags stay above y 1180.
const PIVOT_X = 476, PIVOT_Y = 640, PUSH = 0.028, SWAY = 0.0044;

export default class MagnitudeShort extends Stage {
  tm!: Times;
  caps!: Caps;
  layA!: HTMLCanvasElement;
  layB!: HTMLCanvasElement;
  cA!: Ctx;
  cB!: Ctx;

  build() {
    this.tm = makeTimes(this.ctx.lyrics.lines, this.ctx.audio.beats, this.ctx.end);
    this.caps = new Caps(this.ctx.lyrics.lines, this.ctx.end);
    this.layA = canvas(FW, PANEL_H); this.layB = canvas(FW, PANEL_H);
    this.cA = ctx2(this.layA); this.cB = ctx2(this.layB);
  }

  private scene(c: Ctx, ref: SceneRef, t: number, tIn: number) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    const env: Env = { tm: this.tm, t, S: schemeOf(ref.scheme), ref, tIn };
    const T = this.tm.T;
    const still = ref.page === 'clip' || (ref.page === 'front' && t >= T.backIn!);
    if (!still) {
      let s = 1 + PUSH * ease.outQuad(clamp((t - Math.max(tIn, 0)) / 2.6));
      if (ref.page === 'receipt' && ref.scheme === 'orange') s -= 0.04 * ease.outCubic(clamp((t - T.roll77b!) / 0.6));      // the 77 page pulls back once the number has landed
      if (ref.page === 'cells') for (let k = 0; k < 6; k++) { const a = t - this.tm.setT[k]!; if (a >= 0) s += 0.015 * Math.pow(0.5, a / 0.1); }   // a 1.5 % punch on every token
      c.translate(PIVOT_X, PIVOT_Y); c.rotate(SWAY * Math.sin(t * 0.7)); c.scale(s, s); c.translate(-PIVOT_X, -PIVOT_Y);
    }
    switch (ref.page) {
      case 'front': drawFront(c, env); break;
      case 'pain': drawPain(c, env); break;
      case 'clip': drawClip(c, env); break;
      case 'cells': drawCells(c, env); break;
      case 'receipt': (ref.scheme === 'orange' ? drawSpeed : drawReceipt)(c, env); break;
      case 'machine': drawMachine(c, env); break;
      case 'catch': (ref.scheme === 'red' ? drawSlow : drawCatch)(c, env); break;
    }
    c.restore();
  }

  /** the layout a SceneRef is drawn with: the orange speed page and the red slow page are other layouts than the receipt and the catch page they flood from */
  private layout(r: SceneRef) { return r.page + (r.page === 'receipt' && r.scheme === 'orange' ? '-speed' : r.page === 'catch' && r.scheme === 'red' ? '-slow' : ''); }

  /** the instant the page shown after cut j began: the tb of the last cut up to j that changed the PAGE (a blot between two inks of one page does not restart its push) */
  private pageStart(cuts: Times['cuts'], j: number) {
    for (let i = j; i >= 0; i--) if (this.layout(cuts[i]!.from) !== this.layout(cuts[i]!.to)) return cuts[i]!.tb;
    return -1e9;
  }

  /** the top panel at t: the page of the last cut, or the cut in progress */
  private panel(c: Ctx, t: number) {
    const cuts = this.tm.cuts.filter((x) => x.kind !== 'dim');
    let idx = -1;
    cuts.forEach((x, i) => { if (t >= x.tb) idx = i; });
    if (idx < 0) { this.scene(c, cuts[0]!.from, t, -1e9); return; }
    const cut = cuts[idx]!, u = (t - cut.tb) / cut.td;
    const tA = this.pageStart(cuts, idx - 1), tB = this.pageStart(cuts, idx);          // the push of the page before the cut and of the page after it (the same one for a blot on one page)
    if (u >= 1) { this.scene(c, cut.to, t, tB); return; }
    this.cA.clearRect(0, 0, FW, PANEL_H); this.cB.clearRect(0, 0, FW, PANEL_H);
    this.scene(this.cA, cut.from, t, tA);
    this.scene(this.cB, cut.to, t, tB);
    composite(c, cut, clamp(u), this.layA, this.layB);
  }

  override draw(c: CanvasRenderingContext2D, f: Frame) {
    const t = f.t, T = this.tm.T;
    c.fillStyle = INK; c.fillRect(0, 0, FW, 1920);
    this.panel(c, t);
    // the page dims behind the subscribe card
    const dim = clamp((t - (T.sub0 - 0.1)) / 0.2) * (1 - clamp((t - T.undim) / 0.2));
    if (dim > 0) { c.fillStyle = `rgba(20,19,17,${0.45 * dim})`; c.fillRect(0, 0, FW, PANEL_H); }
    if (t >= T.sub0 && t < T.sub1 + 0.5) subscribe(c, T.sub0 + (t - T.sub0) * SUBK, T.sub0, T.sub0 + (T.sub1 - T.sub0) * SUBK, { x: SCX, y: 730, s: 0.92, dark: false });
    this.caps.slab(c, t);
    drawChunks(c, this.caps, t);
  }

  override post(_f: Frame): PostOverrides {
    return { bloom: 0, bloomThreshold: 2, halation: 0, ca: 0, vignette: 0.12, grain: 0.03 };
  }
}
