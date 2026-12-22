// Captions: one to four words at a time (the script's plan), each word appearing as it is said, the keyword of every chunk
// on a pill in the colour of the ink on the wall. Safe area: centred on x 482, at most 820 px wide, baseline 1445.
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import type { Line } from '@engine/lyrics';
import { font } from '@engine/type';
import { clamp, ease } from '@engine/util';
import { HEAD, BONE, TXT, BRASS, COBALT, RED, LAGOON, type C } from '@ep/look';

export const CAP_Y = 1445;
const CX = 482, SIZE = 84, MAXW = 812;

export const PLAN: number[][] = [[2, 2], [3, 3, 2], [3, 2, 1, 3], [3, 3, 3, 3], [4, 4, 3, 2, 2, 3, 3], [2, 3, 2], [2, 4, 4, 3], [2, 3]];
// the keyword of every chunk (normalised) and its pill colour
const KEYS: [string, string][] = [
  ['painting', COBALT], ['code', COBALT],
  ['word', COBALT], ['blue', COBALT], ['red', RED],
  ['again', RED], ['its', RED], ['turquoise', LAGOON], ['pink', '#D2185F'],
  ['cinetic', LAGOON], ['free', BRASS], ['skill', BRASS], ['agent', BRASS],
  ['brief', BRASS], ['project', BRASS], ['helps', BRASS], ['script', BRASS], ['animation', BRASS], ['music', BRASS], ['export', BRASS],
  ['mit', BRASS], ['9000', BRASS], ['github', BRASS],
  ['catch', RED], ['agent', RED], ['tools', RED], ['ffmpeg', RED],
  ['what', COBALT], ['first', COBALT],
];
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export interface Cap { ch: CapChunk; kw: number; col: string }

export function makeCaps(lines: Line[], to: number): Cap[] {
  const chunks = makeChunks(lines, to, { fam: HEAD, size: SIZE, maxW: MAXW, maxWords: 4, upper: true, plan: PLAN, gap: 40, hold: 0.3 });
  if (chunks.length !== KEYS.length) throw new Error(`caption chunks ${chunks.length} != keywords ${KEYS.length}`);
  // the hook and the closing question are lettered as big headlines on the wall, so they get no second, burned-in caption
  const first = lines[1]!.start - 0.01, last = lines[lines.length - 1]!.start - 0.01;
  const all = chunks.map((ch, i) => {
    const [want, col] = KEYS[i]!;
    const kw = ch.words.findIndex((w) => key(w.w) === want);
    if (kw < 0) throw new Error(`caption keyword "${want}" not in chunk "${ch.texts.join(' ')}"`);
    // a pill sticks out by its padding: keep it inside x 40..900
    const pad = ch.size * 0.2;
    const need = Math.max(ch.width / 2 + pad);
    if (need > 414) { const k = 414 / need; ch.size *= k; ch.width *= k; ch.xs = ch.xs.map((x) => x * k); ch.ws = ch.ws.map((x) => x * k); }
    return { ch, kw, col };
  });
  return all.filter((x) => x.ch.start >= first && x.ch.start < last);
}

export function drawCaptions(c: C, caps: Cap[], t: number) {
  let cur: Cap = caps[0]!;
  drawCaps(c, caps.map((x) => x.ch), t, {
    cx: CX, y: CAP_Y, rise: 22, lead: 0.04,
    before: (ctx, box, ch) => {
      cur = caps.find((x) => x.ch === ch)!;
      // a soft shade behind the words
      const my = box.y - ch.size * 0.36;
      ctx.save(); ctx.globalAlpha = box.a; ctx.translate(CX, my); ctx.scale(1, 0.3);
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 540);
      g.addColorStop(0, 'rgba(10,6,16,0.46)'); g.addColorStop(0.55, 'rgba(10,6,16,0.28)'); g.addColorStop(1, 'rgba(10,6,16,0)');
      ctx.fillStyle = g; ctx.fillRect(-540, -540, 1080, 1080); ctx.restore();
    },
    word: (ctx, d) => {
      const isKw = d.index === cur.kw, capH = d.size * 0.72;
      ctx.save();
      // words still to come hold their place faintly, so a line never sits off centre and grows sideways
      if (d.age < -0.03) {
        ctx.globalAlpha = d.a * 0.3; ctx.font = font(HEAD, d.size); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = BONE; ctx.fillText(d.s, d.x, d.y); ctx.restore();
        return;
      }
      ctx.globalAlpha = d.a * (0.3 + 0.7 * clamp((d.age + 0.03) / 0.05));
      const pop = d.age < 0.14 ? 1 + 0.08 * (1 - clamp((d.age + 0.03) / 0.17)) : 1;
      ctx.translate(d.x + d.w / 2, d.y - capH / 2); ctx.scale(pop, pop); ctx.translate(-(d.x + d.w / 2), -(d.y - capH / 2));
      ctx.font = font(HEAD, d.size); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      if (isKw) {
        const padX = d.size * 0.18, ph = capH * 1.55, py = d.y - capH - (ph - capH) / 2;
        const k = ease.outCubic(clamp((d.age + 0.03) / 0.14));
        ctx.fillStyle = cur.col; ctx.beginPath(); ctx.roundRect(d.x - padX, py, (d.w + padX * 2) * k, ph, 14); ctx.fill();
      } else {
        ctx.lineJoin = 'round'; ctx.lineWidth = d.size * 0.16; ctx.strokeStyle = 'rgba(10,6,16,0.85)'; ctx.strokeText(d.s, d.x, d.y);
      }
      ctx.fillStyle = isKw && cur.col === BRASS ? TXT : BONE;
      ctx.fillText(d.s, d.x, d.y);
      ctx.restore();
    },
  });
}
