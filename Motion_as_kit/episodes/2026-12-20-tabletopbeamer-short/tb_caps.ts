// Captions as PROJECTED text: word-by-word chunks (kit _caps.ts does the timing), tracked heavy caps in moon-white with a violet glow; the word being said
// flashes cyan with a slight chromatic fringe; the whole chunk is cut by a faint DLP pixel-grid mask (the gaps between micromirrors).
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { CpuLayer } from '@kit/_stage';
import type { Line } from '@engine/lyrics';
import { CAPF, ASH, BONE, CYAN, font, punch, clamp, ease } from '@ep/tb_look';

const BOX_W = 900, BOX_H = 170, BASE = 112;
export class Caps {
  chunks: CapChunk[];
  layer = new CpuLayer(BOX_W, BOX_H);
  mask: CanvasPattern | null = null;
  constructor(lines: Line[], to: number, plan: number[][]) {
    this.chunks = makeChunks(lines, to, { fam: CAPF, size: 62, maxW: 835, maxWords: 4, upper: true, plan, gap: 22, tracking: 3, hold: 0.45 });
    // a chunk hands over to the next one when they follow each other closely (no blink at every boundary, and no double exposure of two chunks)
    this.chunks.forEach((c, i) => { const n = this.chunks[i + 1]; if (n && n.start - c.end < 0.25) c.end = Math.max(c.end, n.start - 0.035); });
    const tile = document.createElement('canvas'); tile.width = tile.height = 4;
    const x = tile.getContext('2d')!;
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(3, 0, 1, 4); x.fillRect(0, 3, 4, 1);
    this.mask = this.layer.ctx.createPattern(tile, 'repeat');
  }
  /** draw the chunk(s) active at t, centred on cx with their baseline at y */
  draw(c: CanvasRenderingContext2D, t: number, cx: number, y: number) {
    const act = this.chunks.filter((ch) => t >= ch.start - 0.05 && t <= ch.end);
    if (!act.length) return;
    const L = this.layer, g = L.ctx;
    L.clear();
    drawCaps(g, this.chunks, t, {
      cx: BOX_W / 2, y: BASE, rise: 14, lead: 0.05,
      word: (ctx, d) => {
        const sp = 3 * (d.size / 62);
        ctx.font = font(CAPF, d.size); ctx.letterSpacing = `${sp}px`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
        ctx.globalAlpha = d.a; ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(2,2,10,0.62)'; ctx.lineWidth = 11; ctx.strokeText(d.s, d.x, d.y);    // a dark halo: the letters stay readable over any light
        ctx.globalAlpha = d.a;
        if (d.state === 'future') { ctx.fillStyle = ASH; ctx.globalAlpha = d.a * 0.8; ctx.fillText(d.s, d.x, d.y); }
        else if (d.state === 'past') {
          ctx.strokeStyle = 'rgba(139,92,255,0.22)'; ctx.lineWidth = 9; ctx.strokeText(d.s, d.x, d.y);
          ctx.strokeStyle = 'rgba(139,92,255,0.34)'; ctx.lineWidth = 4; ctx.strokeText(d.s, d.x, d.y);
          ctx.fillStyle = BONE; ctx.fillText(d.s, d.x, d.y);
        } else {
          const k = punch(d.age + 0.03, 0, Math.min(0.08, 7 / Math.max(40, d.w)), 0.09), mx = d.x + d.w / 2, my = d.y - d.size * 0.36;
          ctx.save(); ctx.translate(mx, my); ctx.scale(k, k); ctx.translate(-mx, -my);
          ctx.strokeStyle = 'rgba(39,241,255,0.26)'; ctx.lineWidth = 10; ctx.strokeText(d.s, d.x, d.y);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255,40,120,0.7)'; ctx.fillText(d.s, d.x - 2.6, d.y);
          ctx.fillStyle = 'rgba(0,150,255,0.8)'; ctx.fillText(d.s, d.x + 2.6, d.y);
          ctx.globalCompositeOperation = 'source-over';
          const w = clamp(1 - d.age / 0.14);
          ctx.fillStyle = w > 0.01 ? `rgb(${Math.round(39 + 216 * w)},${Math.round(241 + 14 * w)},255)` : CYAN;
          ctx.fillText(d.s, d.x, d.y);
          ctx.restore();
        }
        ctx.letterSpacing = '0px';
      },
    });
    // the DLP mask: the gaps between micromirrors cut the letters a little
    if (this.mask) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.fillStyle = this.mask; g.fillRect(0, 0, BOX_W, BOX_H); g.restore(); }
    c.drawImage(L.canvas, cx - BOX_W / 2, y - BASE, BOX_W, BOX_H);
    void ease;
  }
}
