// The Immich Short (theme `frost`, kinetic): one continuous stage, a card per spoken line swapped in by the next, Nut doing what
// the sentence says, the bench naming the tool. Frame 0 is a finished hook (WHERE'S THAT PHOTO?, the search bar, a pile of photos)
// and the last frame returns to it, so it loops. Swap times and inner beats come from the words (sfx_cues.py mirrors them).
// Every photo and screen here is our own illustration (tagged); claims: daily/runs/r20261224-2000-1/FACTS.md.
import type { Frame, PostOverrides } from '@engine/scene';
import { W, H } from '@engine/gl';
import { HEX, rgba } from '@engine/palette';
import { font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import * as K from '@ep/kin';
import { makePhotos, makeFaces, makeMap, makeFigure, paint, PW, PH, type PhotoKey, type C } from '@ep/art';

const { CX, HERO_Y: CY, HERO_W: CW, HERO_H: CH, FLOOR: FL } = K.KIN;
const HEAVY = K.HEAVY, BOLD = K.BOLD, MED = K.MED, MONO = K.MONO;
/** '#rrggbb' with an alpha */
const hexA = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
const STARS_K = 123; // github.com/immich-app/immich: 123,829 on 24 Dec 2026
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** on a half frame, so no frame averages two pictures */
const snap = (c: number) => (Math.floor(c * 30) + 0.5) / 30;
const QUERY = 'dog in the snow';

interface Print { k: PhotoKey; x: number; y: number; rot: number; ph: number }
// the pile on the hook card (card coordinates); the three dog photos are in it
const PILE: Print[] = ([
  ['cake', -310, 122, -0.2], ['tree', -130, 112, 0.13], ['dog0', 40, 130, -0.07], ['beach', 200, 100, 0.19], ['grandma', 330, 140, -0.16],
  ['snowman', -250, 228, 0.1], ['mountain', -80, 214, -0.15], ['dog1', 110, 244, 0.06], ['cocoa', 280, 236, 0.17],
  ['city', -330, 318, -0.05], ['fireworks', -170, 330, 0.2], ['kid', 0, 340, -0.11], ['dog2', 180, 338, 0.09], ['dad', 340, 330, -0.2],
] as [PhotoKey, number, number, number][]).map(([k, x, y, rot], i) => ({ k, x, y, rot, ph: i * 1.7 }));
const DOGS: PhotoKey[] = ['dog0', 'dog1', 'dog2'];
const WALL_H = 2400;
/** the match cut: the first dog the search found flies from the hook card to the name card */
const FLIGHT = 17 / 30;

/** how a card arrives and leaves; `cover`: the next card drops over it, so it stays put until then */
interface Swap { enter?: 'push' | 'drop' | 'below' | 'zoom'; exit?: 'left' | 'up' | 'fade'; flipAt?: number; cover?: number }

export default class ImmichShort extends Stage {
  private T: Record<string, number> = {};
  private caps: K.Phrase[] = [];
  private dur = 28.6;
  private P = {} as Record<PhotoKey, HTMLCanvasElement>;
  private F = {} as ReturnType<typeof makeFaces>;
  private map!: HTMLCanvasElement;
  private wallImg!: HTMLCanvasElement;
  private fore: HTMLCanvasElement[] = []; // out-of-focus prints nearest the lens
  private shots: HTMLCanvasElement[] = []; // grandma in three places

  build() {
    this.P = makePhotos();
    this.F = makeFaces();
    this.map = makeMap(CW, CH);
    const granny = makeFigure('grandma');
    this.shots = (['tree', 'beach', 'cake'] as PhotoKey[]).map((k, i) => paint(PW, PH, (c) => {
      c.drawImage(this.P[k], 0, 0);
      c.drawImage(granny, i === 1 ? 190 : -20, 90, 300, 300);
    }));
    // the camera roll behind the hook: a tall wall of small prints that wraps top to bottom
    const roll: PhotoKey[] = ['cake', 'tree', 'dog0', 'beach', 'grandma', 'snowman', 'mountain', 'dog1', 'cocoa', 'city', 'kid', 'fireworks', 'dog2', 'dad', 'mom'];
    this.wallImg = paint(W, WALL_H, (c) => {
      for (let i = 0; i < 96; i++) {
        const x = 90 + (i % 6) * 180 + (hash(i, 61) - 0.5) * 50, y = 75 + Math.floor(i / 6) * 150 + (hash(i, 62) - 0.5) * 36;
        for (const dy of [-WALL_H, 0, WALL_H]) this.print(c, this.P[roll[(i * 7) % roll.length]!], x, y + dy, 150, (hash(i, 63) - 0.5) * 0.36, { border: 5 });
      }
    });
    // out of focus, like a far layer (composed tall first, so the wrap seam stays clean)
    const sharp = this.wallImg;
    const tall = paint(W, WALL_H + 40, (c) => { for (const dy of [-WALL_H, 0, WALL_H]) c.drawImage(sharp, 0, dy + 20); });
    this.wallImg = paint(W, WALL_H, (c) => { c.filter = 'blur(3px)'; c.drawImage(tall, 0, -20); });
    this.fore = (['cake', 'dog1', 'beach', 'grandma'] as PhotoKey[]).map((k) => paint(420, 340, (c) => { c.filter = 'blur(11px)'; this.print(c, this.P[k], 210, 170, 300, 0, { border: 12 }); }));
    const L = this.ctx.lyrics.lines;
    const at = (line: number, word: string, nth = 0) => {
      const w = L[line]!.words.filter((x) => key(x.w) === key(word))[nth];
      if (!w) throw new Error(`no word '${word}' #${nth} in line ${line}`);
      return w.start;
    };
    this.dur = this.ctx.audio.duration;
    Object.assign(this.T, {
      dogs: at(0, 'whole') - 0.6,
      c1: snap(L[1]!.start - 0.16), immich: at(1, 'Immich'), describe: at(1, 'describe'),
      c2: snap(L[2]!.start - 0.16), free: at(2, 'free'), os: at(2, 'open-source'), c2b: snap(at(2, 'on') - 0.06), server: at(2, 'server'),
      c3: snap(L[3]!.start - 0.04), backup: at(3, 'backup'), d2: snap(at(3, 'phone') - 0.02), uploads: at(3, 'uploads'), newW: at(3, 'new'), shots: at(3, 'shots'),
      c4: snap(L[4]!.start - 0.16), reads: at(4, 'reads'), e2: snap(at(4, 'so') - 0.05), typing: at(4, 'typing'), inW: at(4, 'in', 1), snow: at(4, 'snow'),
      c5: snap(L[5]!.start + 0.2), faces: at(5, 'faces'), f2: snap(at(5, 'trips') - 0.05), mapW: at(5, 'map'),
      c6: snap(L[6]!.start + 0.1), github: at(6, 'GitHub'), stars: at(6, 'stars'), g2: snap(at(6, 'and') - 0.05), version: at(6, 'version'), four: at(6, '4'),
      c7: snap(L[7]!.start - 0.26), catchLine: L[7]!.start, catch: at(7, 'catch'), yours: at(7, 'server'), its: at(7, 'its'), back: at(7, 'back'), it: at(7, 'it'), up: at(7, 'up'),
      c8: snap(L[8]!.start), what: at(8, 'what'), search: at(8, 'search'), first: at(8, 'first'),
    });
    this.T.loop = snap(this.dur - 0.5);
    // the keyword of each chunk sits on a pill
    this.caps = K.phrases(L, ['find', 'photo', 'whole', 'roll', 'Immich', 'describe', 'free', 'open-source', 'library', 'server', 'backup', 'phone', 'uploads', 'shots',
      'reads', 'each', 'typing', 'dog', 'snow', 'faces', 'puts', 'trips', 'map', '120,000+', 'stars', 'version', 'arrived', 'catch', 'back', 'what', 'search', 'first'],
      this.dur, { splits: ['photo', 'on', 'dog'] });
  }

  // ------------------------------------------------------------------------------------------ small art
  /** a photo print centred at (x, y): soft shadow, white border, the picture */
  private print(c: C, img: CanvasImageSource, x: number, y: number, w: number, rot = 0, o: { border?: number; ring?: string; a?: number; s?: number } = {}) {
    const h = w * 0.75, b = o.border ?? Math.max(6, w * 0.045);
    c.save(); c.translate(x, y); c.rotate(rot); if (o.s !== undefined) c.scale(o.s, o.s); if (o.a !== undefined) c.globalAlpha *= o.a;
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(-w / 2 - b + 4, -h / 2 - b + 12, w + 2 * b, h + 2 * b);
    c.fillStyle = '#FBFDFC'; c.fillRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b);
    c.drawImage(img, -w / 2, -h / 2, w, h);
    if (o.ring) { c.strokeStyle = o.ring; c.lineWidth = 9; c.beginPath(); c.roundRect(-w / 2 - b - 6, -h / 2 - b - 6, w + 2 * b + 12, h + 2 * b + 12, 12); c.stroke(); }
    c.restore();
  }

  private tick(c: C, x: number, y: number, r: number, k = 1, fill: string = HEX.acid, col: string = HEX.ink) {
    if (k <= 0) return;
    c.save(); c.translate(x, y); c.scale(k, k);
    c.fillStyle = fill; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.strokeStyle = col; c.lineWidth = r * 0.24; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-r * 0.45, 0.02 * r); c.lineTo(-r * 0.1, r * 0.36); c.lineTo(r * 0.48, -r * 0.3); c.stroke();
    c.restore();
  }

  /** the search field of the app (recreated): magnifier, placeholder or typed text, caret */
  private searchBar(c: C, x: number, y: number, w: number, h: number, typed: string, t: number, o: { light?: boolean; size?: number; glow?: boolean } = {}) {
    const size = o.size ?? h * 0.42, light = o.light ?? false;
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.roundRect(x, y + 8, w, h, h / 2); c.fill();
    c.fillStyle = light ? '#FFFFFF' : '#06140F'; c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill();
    c.strokeStyle = o.glow ? HEX.signal : light ? '#C8D9D2' : HEX.graphite; c.lineWidth = o.glow ? 6 : 4; c.stroke();
    const ix = x + h * 0.55, iy = y + h * 0.47;
    c.strokeStyle = light ? '#3B5B52' : HEX.ash; c.lineWidth = h * 0.08; c.lineCap = 'round';
    c.beginPath(); c.arc(ix, iy, h * 0.17, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(ix + h * 0.12, iy + h * 0.12); c.lineTo(ix + h * 0.25, iy + h * 0.25); c.stroke();
    const tx = x + h * 0.98, ty = y + h * 0.5 + size * 0.34;
    c.font = font(typed ? HEAVY : MED, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = typed ? (light ? HEX.ink : HEX.bone) : (light ? '#6E867E' : HEX.ash);
    c.fillText(typed || 'Search your photos', tx, ty);
    if (Math.floor(t * 2.4) % 2 === 0 || (typed.length > 0 && typed !== QUERY)) {
      c.fillStyle = HEX.signal; c.fillRect(tx + (typed ? measure(typed, HEAVY, size) + 6 : -10), ty - size * 0.8, 5, size);
    }
    c.restore();
  }

  private illu(c: C, x: number, y: number, col = 'rgba(245,250,246,0.9)', back = 'rgba(0,0,0,0.5)', size = 28) {
    c.save(); c.font = font(BOLD, size); c.letterSpacing = '2px';
    const w = measure('ILLUSTRATION', BOLD, size, 2) + 24;
    c.fillStyle = back; c.beginPath(); c.roundRect(x - w, y - size * 1.15, w, size * 1.57, 10); c.fill();
    c.fillStyle = col; c.textAlign = 'right'; c.fillText('ILLUSTRATION', x - 10, y);
    c.letterSpacing = '0px'; c.restore();
  }

  /** Immich's five-petal mark (its brand colours), to say which tool this is */
  private flower(c: C, x: number, y: number, r: number) {
    const cols = ['#FA2921', '#ED79B5', '#FFB400', '#1E83F7', '#18C249'];
    for (let i = 0; i < 5; i++) {
      c.save(); c.translate(x, y); c.rotate((i * TAU) / 5);
      c.fillStyle = cols[i]!; c.beginPath(); c.ellipse(0, -r * 0.55, r * 0.36, r * 0.5, 0, 0, TAU); c.fill();
      c.restore();
    }
  }

  /** a little home server box (our own drawing), centred; `lit` = activity 0..1 */
  private server(c: C, x: number, y: number, s: number, t: number, lit: number) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(14, 96, 170, 20, 0, 0, TAU); c.fill();
    c.strokeStyle = '#1B2B27'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-122, 50); c.bezierCurveTo(-180, 60, -150, 100, -205, 98); c.stroke();
    // top, side, front
    c.fillStyle = '#F4F8F7'; c.beginPath(); c.moveTo(-124, -78); c.lineTo(-92, -108); c.lineTo(158, -108); c.lineTo(126, -78); c.closePath(); c.fill();
    c.fillStyle = '#9FB5AE'; c.beginPath(); c.moveTo(126, -78); c.lineTo(158, -108); c.lineTo(158, 58); c.lineTo(126, 90); c.closePath(); c.fill();
    c.fillStyle = '#D9E5E1'; c.beginPath(); c.roundRect(-124, -78, 250, 168, 12); c.fill();
    for (const [i, by] of [[0, -58], [1, -6]] as const) {
      c.fillStyle = '#243B35'; c.beginPath(); c.roundRect(-104, by, 164, 40, 8); c.fill();
      c.fillStyle = '#48655D'; c.beginPath(); c.roundRect(-90, by + 14, 94, 11, 5); c.fill();
      const on = lit > 0 && Math.floor(t * 9 + i * 1.7) % 3 !== 0;
      c.fillStyle = on ? HEX.acid : '#3F6A5C'; c.beginPath(); c.arc(40, by + 20, 8, 0, TAU); c.fill();
    }
    c.fillStyle = HEX.signal; c.beginPath(); c.arc(95, -44, 12, 0, TAU); c.fill();
    c.strokeStyle = '#8AA49C'; c.lineWidth = 6;
    for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(78 + i * 8, 8); c.lineTo(78 + i * 8, 52); c.stroke(); }
    c.fillStyle = '#8AA49C'; for (let i = 0; i < 9; i++) c.fillRect(-100 + i * 18, 62, 9, 9);
    c.restore();
  }

  private phone(c: C, x: number, y: number, w: number, h: number, screen: (sw: number, sh: number) => void) {
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.roundRect(-w / 2 + 6, -h / 2 + 16, w, h, w * 0.14); c.fill();
    c.fillStyle = '#0A0F0E'; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, w * 0.14); c.fill();
    c.strokeStyle = '#3D4A47'; c.lineWidth = 4; c.stroke();
    const m = w * 0.035, sw = w - 2 * m, sh = h - 2 * m;
    c.beginPath(); c.roundRect(-sw / 2, -sh / 2, sw, sh, w * 0.11); c.fillStyle = '#101418'; c.fill();
    c.save(); c.clip(); c.translate(-sw / 2, -sh / 2); screen(sw, sh); c.restore();
    c.fillStyle = '#000000'; c.beginPath(); c.roundRect(-w * 0.14, -h / 2 + m + 8, w * 0.28, w * 0.07, w * 0.035); c.fill();
    c.restore();
  }

  private photoGlyph(c: C, x: number, y: number, s: number) {
    c.save(); c.translate(x, y); c.strokeStyle = HEX.ink; c.fillStyle = HEX.ink; c.lineWidth = s * 0.18; c.lineJoin = 'round';
    c.beginPath(); c.roundRect(-s, -s * 0.8, s * 2, s * 1.6, s * 0.3); c.stroke();
    c.beginPath(); c.moveTo(-s * 0.7, s * 0.5); c.lineTo(-s * 0.15, -s * 0.15); c.lineTo(s * 0.2, s * 0.2); c.lineTo(s * 0.45, -s * 0.05); c.lineTo(s * 0.75, s * 0.5); c.closePath(); c.fill();
    c.beginPath(); c.arc(s * 0.4, -s * 0.38, s * 0.17, 0, TAU); c.fill();
    c.restore();
  }

  /** how far the whole card has grown: a slow push of 4 % over its beat (the hook and loop cards hold still) */
  private zoomAt(t: number, tIn: number, tOut: number) {
    return tIn === this.T.loop ? 1 : 1 + 0.04 * ease.inOutQuad(clamp((t - tIn) / (tOut - tIn)));
  }

  private settle(t: number, tIn: number) { return -18 * Math.sin(Math.PI * clamp((t - tIn - K.PUSH) / 0.2)); }

  private wrap(c: C, t: number, tIn: number, tOut: number, fill: string, draw: () => void, o: Swap = {}) {
    const P = K.PUSH, enter = o.enter ?? 'push', exit = o.exit ?? 'left';
    const end = o.cover !== undefined ? o.cover + 0.36 : tOut + P;
    if (t < tIn || t >= end) return;
    const a = tIn <= 0 ? 1 : ease.inOutCubic(clamp((t - tIn) / P));
    const b = o.cover !== undefined ? 0 : ease.inOutCubic(clamp((t - tOut) / P));
    let x = 0, y = 0, rot = 0, sc = 1, alpha = 1;
    if (enter === 'push' && tIn > 0) {
      x = (1 - a) * 1080 + (tIn === this.T.loop ? 0 : this.settle(t, tIn));
      rot = (1 - a) * 0.05;
    } else if (enter === 'drop') {
      // the catch drops in from the top and shakes as it lands
      const s = t - tIn - 0.36;
      x = s > 0 ? 14 * Math.sin(s * 70) * Math.exp(-s * 18) : 0;
      y = -(1 - ease.outCubic(clamp((t - tIn) / 0.36))) * 900;
    } else if (enter === 'below') {
      y = (1 - a) * 1100;
    } else if (enter === 'zoom') {
      // zoom through: the card grows out of the 'your words' dot of the card before it
      const k = ease.outCubic(clamp((t - tIn) / P));
      sc = lerp(0.3, 1, k); x = 198 * (1 - k); y = 31 * (1 - k); alpha = clamp((t - tIn) / 0.07);
    }
    if (exit === 'left') { x -= b * 1080; rot -= b * 0.05; }
    else if (exit === 'up') y -= b * 1100;
    else { sc *= 1 + 0.12 * b; alpha *= 1 - b; }
    let z = this.zoomAt(t, tIn, tOut);
    if (o.cover !== undefined && t > tOut) z = lerp(z, 1, clamp((t - tOut) / 0.3));
    const u = o.flipAt === undefined ? 0 : clamp((t - o.flipAt + 0.15) / 0.3);
    const turn = o.flipAt === undefined ? 1 : Math.max(0.03, Math.abs(Math.cos(Math.PI * u))), shade = Math.sin(Math.PI * u);
    const [dx, dy, drot] = this.sway(t);
    c.save();
    c.globalAlpha *= alpha;
    c.translate(CX + x + dx, CY + y + dy); c.rotate(rot + drot);
    c.scale(turn * z * sc, (1 + 0.06 * shade) * z * sc);
    this.under(c, fill);
    K.card(c, CW, CH, fill);
    c.save();
    c.beginPath(); c.roundRect(-CW / 2 + 2, -CH / 2 + 2, CW - 4, CH - 4, 42); c.clip();
    // the content moves slower than its frame: a little depth on every swap
    if (enter !== 'zoom') c.translate(-0.15 * x, enter === 'below' || exit === 'up' ? -0.15 * y : 0);
    draw();
    if (shade > 0) { c.fillStyle = `rgba(0,0,0,${0.35 * shade})`; c.fillRect(-CW / 2 - 200, -CH / 2 - 200, CW + 400, CH + 400); }
    c.restore();
    this.light(c);
    c.restore();
  }

  /** a slow hand-held camera: whole cycles per loop, zero at t = 0, so frame 0 and the loop are unchanged */
  private sway(t: number): [number, number, number] {
    const u = (t / this.dur) * TAU;
    return [9 * Math.sin(u * 4), 6 * Math.sin(u * 3), 0.009 * Math.sin(u * 2)];
  }

  /** under the card: the light it throws, its soft shadow on the floor and the side of the slab */
  private under(c: C, fill: string) {
    const g = c.createRadialGradient(0, 0, CW * 0.42, 0, 0, CW * 0.74);
    g.addColorStop(0, hexA(fill, 0.22)); g.addColorStop(1, hexA(fill, 0));
    c.fillStyle = g; c.fillRect(-CW * 0.75, -CW * 0.75, CW * 1.5, CW * 1.5);
    c.save(); c.translate(0, CH / 2 + 112); c.scale(1, 0.1);
    const s = c.createRadialGradient(0, 0, 0, 0, 0, CW * 0.52);
    s.addColorStop(0, 'rgba(0,0,0,0.6)'); s.addColorStop(0.55, 'rgba(0,0,0,0.34)'); s.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = s; c.fillRect(-CW * 0.52, -CW * 0.52, CW * 1.04, CW * 1.04);
    c.restore();
    c.fillStyle = 'rgba(2,10,8,0.72)'; c.beginPath(); c.roundRect(-CW / 2 + 12, -CH / 2 + 18, CW, CH, 46); c.fill();
  }

  /** light from the top left across the card, and a lit top edge */
  private light(c: C) {
    c.save(); c.beginPath(); c.roundRect(-CW / 2, -CH / 2, CW, CH, 44); c.clip();
    const g = c.createLinearGradient(-CW / 2, -CH / 2, CW / 4, CH / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.1)'); g.addColorStop(0.38, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.15)');
    c.fillStyle = g; c.fillRect(-CW / 2, -CH / 2, CW, CH);
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-CW / 2 + 44, -CH / 2 + 2); c.lineTo(CW / 2 - 44, -CH / 2 + 2); c.stroke();
  }

  /** two pictures on one card: a clean cut to the second at x with a short punch-in (no see-through overlap) */
  private phases(c: C, t: number, x: number, a: () => void, b: () => void, fill?: string) {
    if (t < x) { a(); return; }
    c.save();
    const s = 1 + 0.06 * (1 - ease.outCubic(clamp((t - x) / 0.3)));
    c.scale(s, s);
    if (fill) { c.fillStyle = fill; c.fillRect(-CW / 2, -CH / 2, CW, CH); }
    b();
    c.restore();
  }

  // ------------------------------------------------------------------------------------------ cards
  /** A, 0.0: the hook. `t` = 0 is the loop picture. */
  private hook(c: C, t: number) {
    const T = this.T, t0 = T.dogs!;
    // the pile is shuffled once as the search starts (zero at t = 0, so the loop holds)
    const shuffle = Math.sin(Math.PI * clamp((t - 0.05) / 0.3)), f = Math.round(t * 30) / 30;
    for (const p of PILE) {
      if (DOGS.includes(p.k) && t >= t0 + DOGS.indexOf(p.k) * 0.13) continue;
      const x = p.x * (1 + 0.06 * shuffle) + Math.sin(t * 2.3 + p.ph) * 4, y = p.y * (1 + 0.06 * shuffle) + Math.cos(t * 1.9 + p.ph) * 4;
      const rot = p.rot + Math.sin(t * 1.7 + p.ph) * 0.025 + shuffle * (hash(p.ph * 10, 5) - 0.5) * 0.24, dim = K.to(t, t0, t0 + 0.3);
      this.print(c, this.P[p.k], x, y, 176, rot);
      if (dim > 0) { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = rgba('ink', 0.55 * dim); c.fillRect(-97, -74, 194, 148); c.restore(); }
    }
    // the headline band
    c.fillStyle = HEX.signal; c.fillRect(-CW / 2, -CH / 2, CW, 278);
    c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(-CW / 2, -CH / 2 + 278, CW, 10);
    K.label(c, 'WHERE’S THAT', 0, -268, 96, { fam: HEAVY, col: HEX.ink });
    K.label(c, 'PHOTO?', 0, -132, 170, { fam: HEAVY, col: HEX.ink });
    const n = Math.floor(clamp((f + 0.05) / 0.9) * QUERY.length + 1e-6);
    this.searchBar(c, -388, -78, 776, 102, QUERY.slice(0, n), t, { glow: n > 0, size: 46 });
    // the matching photos come out of the pile
    DOGS.forEach((k, i) => {
      const s0 = t0 + i * 0.13;
      // the first one leaves this card for the name card (the match cut, drawn in draw())
      if (t < s0 || (i === 0 && t >= T.c1!)) return;
      const p = PILE.find((q) => q.k === k)!, u = ease.outCubic(clamp((t - s0) / 0.4));
      const tx = [-262, 0, 262][i]!, ty = 196 + (i === 1 ? -14 : 0);
      this.print(c, this.P[k], lerp(p.x, tx, u), lerp(p.y, ty, u), lerp(176, 214, u), lerp(p.rot, [-0.07, 0.02, 0.06][i]!, u), { ring: u > 0.6 ? HEX.acid : undefined });
      this.tick(c, tx + 90, ty - 92, 28, K.pop(t, s0 + 0.34, 0.25));
    });
    this.illu(c, 396, -350, HEX.bone, 'rgba(0,0,0,0.55)', 20);
  }

  /** B: the name, and "you just describe it" */
  private nameCard(c: C, t: number) {
    const T = this.T;
    K.burst(c, t, T.describe! + 0.42, 0, 230, HEX.signal, 26, 7, 1.1); // behind the bubble and the photo
    // the name is there as the card arrives: the app's mark, then the word
    const nw = measure('Immich', HEAVY, 160), x0 = -(104 + 28 + nw) / 2;
    this.flower(c, x0 + 52, -262, 54);
    K.label(c, 'Immich', x0 + 132, -208, 160, { fam: HEAVY, col: HEX.ink, align: 'left' });
    K.popAt(c, t, T.immich! + 0.08, 0, -140, () => K.pill(c, 'say it like “image”', 0, 0, { size: 40, fill: HEX.ink2, col: HEX.bone }));
    // the description, spoken into a bubble
    K.popAt(c, t, T.immich! + 0.15, 0, -10, () => {
      c.fillStyle = HEX.signal; c.beginPath(); c.roundRect(-370, -56, 740, 112, 56); c.fill();
      c.beginPath(); c.moveTo(218, 50); c.lineTo(292, 100); c.lineTo(276, 40); c.closePath(); c.fill();
      const q = `“the ${QUERY}”`, n = Math.floor(clamp((Math.round(t * 30) / 30 - T.immich! - 0.2) / 0.8) * q.length + 1e-6);
      K.label(c, q.slice(0, n), -measure(q, HEAVY, 56) / 2, 20, 56, { fam: HEAVY, col: HEX.ink, align: 'left' });
    });
    if (t >= T.c1! + FLIGHT) {
      const grow = 16 * ease.inOutQuad(clamp((t - 4.25) / 0.55));
      this.print(c, this.P.dog0, 0, 224, 312 + grow, -0.035, { border: 13 });
    }
    this.tick(c, 168, 118, 46, K.pop(t, T.describe! + 0.45, 0.25));
    this.illu(c, -170, 356, undefined, undefined, 22);
  }

  /** C: a free, open-source photo library: the app's dark timeline, pulled back to show many more photos */
  private library(c: C, t: number) {
    const T = this.T;
    const keys: PhotoKey[] = ['cake', 'dog0', 'beach', 'grandma', 'mountain', 'snowman', 'kid', 'fireworks', 'cocoa', 'tree', 'dad', 'city', 'mom', 'dog1', 'dog2'];
    c.fillStyle = '#0B0B0D'; c.fillRect(-CW / 2 - 20, -CH / 2 - 20, CW + 40, CH + 40);
    // the grid: justified rows, far wider and taller than the window, seen from closer first
    const s = lerp(1, 0.42, ease.inOutCubic(clamp((t - (T.c2b! - 1.25)) / 1.1))), drift = (t - T.c2!) * 14;
    c.save(); c.beginPath(); c.rect(-392, -252, 764, 504); c.clip();
    c.translate(-10, 0); c.scale(s, s); c.translate(0, -drift);
    // only the rows and prints inside the window
    for (let r = Math.floor((drift - 252 / s - 150) / 158); r <= Math.ceil((drift + 252 / s + 76) / 158); r++) {
      let x = -1100 - hash(r, 3) * 160;
      for (let i = 0; x < 390 / s; i++) {
        const w = 160 + 90 * hash(i, r, 7);
        if (x + w > -390 / s) c.drawImage(this.P[keys[(((i * 7 + r * 4) % keys.length) + keys.length) % keys.length]!], x, r * 158 - 76, w, 150);
        x += w + 8;
      }
    }
    c.restore();
    // the app's top bar, a date header and the year scrubber
    this.flower(c, -362, -318, 26);
    K.label(c, 'immich', -322, -304, 40, { fam: HEAVY, col: '#E8EAF0', align: 'left' });
    this.searchBar(c, -140, -350, 512, 66, '', t, { size: 28 });
    K.label(c, 'December 2026', -386, -262, 30, { fam: BOLD, col: '#C9CCD6', align: 'left' });
    c.fillStyle = 'rgba(157,153,187,0.35)'; c.fillRect(392, -240, 5, 480);
    const sy = -240 + 420 * clamp((t - T.c2!) / 3);
    c.fillStyle = '#ADCBFA'; c.beginPath(); c.roundRect(378, sy, 34, 26, 12); c.fill();
    K.stamp(c, t, T.free!, 'FREE', -276, 304, { col: HEX.ink, fill: HEX.signal, size: 60, rot: -0.08, from: 1.3 });
    K.popAt(c, t, T.os!, -8, 304, () => K.pill(c, 'open source', 0, 0, { size: 36, fill: HEX.ink, col: HEX.acid, line: HEX.acid }));
    K.popAt(c, t, T.os! + 0.25, 262, 304, () => K.pill(c, 'AGPL-3.0', 0, 0, { size: 32, fill: HEX.ink, col: HEX.bone, line: HEX.graphite }));
    this.illu(c, 372, 364, undefined, undefined, 18);
  }

  private home(c: C, t: number) {
    const T = this.T;
    // your house, the server inside it
    c.strokeStyle = HEX.ash; c.lineWidth = 14; c.lineJoin = 'round'; c.lineCap = 'round';
    c.fillStyle = 'rgba(245,250,246,0.05)';
    c.beginPath(); c.moveTo(-340, -104); c.lineTo(0, -362); c.lineTo(340, -104); c.lineTo(294, -104); c.lineTo(294, 254); c.lineTo(-294, 254); c.lineTo(-294, -104); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = HEX.ember; c.beginPath(); c.roundRect(-52, -252, 104, 88, 12); c.fill();
    c.strokeStyle = HEX.ink; c.lineWidth = 8; c.beginPath(); c.moveTo(0, -252); c.lineTo(0, -164); c.moveTo(-52, -208); c.lineTo(52, -208); c.stroke();
    this.server(c, -6, 66, 1.32, t, t >= T.server! - 0.25 ? 1 : 0);
    // photos settle into it
    for (let i = 0; i < 4; i++) {
      const s0 = T.c2b! + 0.04 + i * 0.12, u = clamp((t - s0) / 0.42);
      if (u <= 0 || u >= 1) continue;
      const k = ease.inQuad(u), sx = [-300, -180, 190, 310][i]!;
      this.print(c, this.P[(['dog0', 'cake', 'grandma', 'beach'] as PhotoKey[])[i]!], lerp(sx, -10, k), lerp(-64, 16, u) - Math.sin(u * Math.PI) * 120, lerp(150, 70, u), (i - 1.5) * 0.2 * (1 - u), { border: 5, a: 1 - clamp((u - 0.8) * 5) });
    }
    K.popAt(c, t, T.c2b! + 0.02, 0, 306, () => K.pill(c, 'on your own server', 0, 0, { size: 44, fill: HEX.signal, col: HEX.ink }));
  }

  /** D1: turn on backup (the app's backup screen, recreated) */
  private backupScreen(c: C, t: number) {
    const T = this.T, on = K.glide(t, T.backup! - 0.04, T.backup! + 0.2);
    // the camera pushes into the switch as it is tapped
    const k = 1 + 0.18 * K.glide(t, T.backup! - 0.3, T.backup! + 0.25);
    c.save(); c.translate(70, 221); c.scale(k, k); c.translate(-70, -221);
    this.phone(c, -60, 0, 468, 690, (sw, sh) => {
      K.label(c, '‹', 34, 94, 56, { col: '#ADCBFA' });
      K.label(c, 'Backup', sw / 2, 90, 40, { fam: HEAVY, col: '#E8EEF4' });
      const box = (y: number, h: number) => { c.fillStyle = '#1B2026'; c.beginPath(); c.roundRect(18, y, sw - 36, h, 24); c.fill(); c.strokeStyle = '#39424C'; c.lineWidth = 2; c.stroke(); };
      box(120, 150);
      K.label(c, 'Backup Albums', 42, 166, 30, { fam: HEAVY, col: '#E8EEF4', align: 'left' });
      K.label(c, 'Albums to be backed up', 42, 204, 21, { fam: MED, col: '#9AA6B2', align: 'left' });
      K.label(c, 'Selected: Recents', 42, 244, 23, { col: '#ADCBFA', align: 'left' });
      c.fillStyle = '#ADCBFA'; c.beginPath(); c.roundRect(sw - 136, 144, 96, 48, 24); c.fill();
      K.label(c, 'Select', sw - 88, 176, 22, { fam: HEAVY, col: '#0F1B2E' });
      box(292, 164);
      K.label(c, 'Backup', 42, 340, 30, { fam: HEAVY, col: '#E8EEF4', align: 'left' });
      K.label(c, 'Backed up photos and videos', 42, 380, 21, { fam: MED, col: '#9AA6B2', align: 'left' });
      // uploading once the switch is on (a bar, no made-up counts)
      c.fillStyle = '#2C333C'; c.beginPath(); c.roundRect(42, 414, sw - 84, 16, 8); c.fill();
      const up = clamp((t - T.backup! - 0.25) / 1.4);
      if (up > 0) { c.fillStyle = '#ADCBFA'; c.beginPath(); c.roundRect(42, 414, Math.max(16, (sw - 84) * up), 16, 8); c.fill(); }
      // the switch row
      c.fillStyle = '#20262E'; c.beginPath(); c.roundRect(18, sh - 186, sw - 36, 116, 28); c.fill();
      c.strokeStyle = HEX.signal; c.lineWidth = 6; c.stroke();
      K.label(c, 'Enable Backup', 40, sh - 117, 30, { fam: HEAVY, col: '#C9DBFF', align: 'left' });
      c.fillStyle = on > 0.5 ? '#34C759' : '#4A525C'; c.beginPath(); c.roundRect(sw - 138, sh - 156, 100, 56, 28); c.fill();
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(sw - 110 + 44 * on, sh - 128, 23, 0, TAU); c.fill();
    });
    // the tap: a touch dot on the switch
    const tap = clamp((t - (T.backup! - 0.32)) / 0.26), rel = clamp((t - (T.backup! + 0.22)) / 0.2);
    if (tap > 0 && rel < 1) {
      const x = lerp(170, 70, ease.outCubic(tap)), y = lerp(303, 221, ease.outCubic(tap));
      c.fillStyle = `rgba(255,255,255,${0.55 * (1 - rel)})`; c.beginPath(); c.arc(x, y, 34 - 6 * clamp((t - T.backup! + 0.04) / 0.1), 0, TAU); c.fill();
      c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - rel)})`; c.lineWidth = 5; c.stroke();
      const ring = clamp((t - (T.backup! - 0.04)) / 0.35);
      if (ring > 0 && ring < 1) { c.strokeStyle = rgba('signal', 1 - ring); c.lineWidth = 8; c.beginPath(); c.arc(70, 221, 30 + 80 * ring, 0, TAU); c.stroke(); }
    }
    c.restore();
    this.illu(c, 408, -336, HEX.bone, 'rgba(0,0,0,0.6)', 22);
  }

  /** D2: the phone uploads new shots to the server */
  private upload(c: C, t: number) {
    const T = this.T;
    const fly = [T.d2! + 0.1, T.uploads! + 0.15, T.newW! + 0.02, T.shots! + 0.02];
    const sent = fly.filter((s) => t >= s + 0.62).length;
    K.label(c, 'new shots upload', 0, -272, 56, { fam: HEAVY, col: HEX.ink });
    this.phone(c, -262, 4, 236, 430, (sw) => {
      const keys: PhotoKey[] = ['dog1', 'cake', 'dog2', 'snowman', 'cocoa', 'tree', 'kid', 'beach', 'dog0', 'mountain', 'city', 'mom'];
      keys.forEach((k, i) => {
        const x = 6 + (i % 3) * ((sw - 6) / 3), y = 48 + Math.floor(i / 3) * 84;
        c.drawImage(this.P[k], x, y, (sw - 24) / 3, 78);
        if (i < sent) this.tick(c, x + (sw - 24) / 3 - 12, y + 66, 11, 1, HEX.acid);
      });
    });
    this.server(c, 214, 46, 1.06, t, sent > 0 ? 1 : 0.0);
    const bz = (u: number): [number, number] => { const m = 1 - u; return [m * m * -250 + 2 * m * u * -20 + u * u * 190, m * m * -150 + 2 * m * u * -330 + u * u * -40]; };
    c.strokeStyle = rgba('ink', 0.55); c.lineWidth = 7; c.setLineDash([16, 18]); c.lineDashOffset = -t * 60;
    c.beginPath(); c.moveTo(...bz(0.06)); for (let i = 3; i <= 40; i++) c.lineTo(...bz((i / 40) * 0.94)); c.stroke(); c.setLineDash([]);
    fly.forEach((s, i) => {
      const u = clamp((t - s) / 0.62);
      if (u <= 0 || u >= 1) return;
      const [x, y] = bz(ease.inOutQuad(u));
      this.print(c, this.P[(['dog0', 'cake', 'dog1', 'grandma'] as PhotoKey[])[i]!], x, y, 110 - 30 * clamp((u - 0.7) / 0.3), Math.sin(u * 5 + i) * 0.14, { border: 5 });
    });
    for (const s of fly) K.burst(c, t, s + 0.62, 190, -40, HEX.signal, 14, 13, 0.55);
    this.tick(c, 328, -84, 38, K.pop(t, fly[0]! + 0.62, 0.25));
    K.popAt(c, t, T.d2! + 0.2, -210, 292, () => K.pill(c, 'Wi-Fi by default', 0, 0, { size: 34, fill: HEX.ink, col: HEX.bone }));
    K.popAt(c, t, T.d2! + 0.4, 190, 292, () => K.pill(c, 'background backup', 0, 0, { size: 34, fill: HEX.ink, col: HEX.acid }));
    this.illu(c, 396, -336, HEX.bone);
  }

  /** E1: every photo is read into numbers */
  private reading(c: C, t: number) {
    const T = this.T;
    const keys: PhotoKey[] = ['dog0', 'cake', 'dog1'];
    K.label(c, 'each photo → numbers', 0, -290, 56, { fam: HEAVY, col: HEX.ink });
    keys.forEach((k, i) => {
      const [x, y] = this.gridPos(i);
      this.print(c, this.P[k], x, y, 236, 0, { border: 8 });
      const s0 = T.reads! - 0.1 + i * 0.15, sc = clamp((t - s0) / 0.45);
      if (sc > 0 && sc < 1) { c.fillStyle = rgba('acid', 0.85); c.fillRect(x - 126, y - 92 + 184 * sc - 5, 252, 10); c.fillStyle = rgba('acid', 0.18); c.fillRect(x - 118, y - 89, 236, 176 * sc); }
      // the photo's numbers, as a column (a string of numbers, big enough to read)
      c.fillStyle = 'rgba(11,31,28,0.07)'; c.beginPath(); c.roundRect(x - 80, -2, 160, 252, 20); c.fill();
      this.vec(i).forEach((v, r) => {
        if (t >= s0 + 0.18 + r * 0.08) K.label(c, v, x, 56 + r * 62, 48, { fam: MONO, col: '#1E5E4E' });
      });
    });
    this.illu(c, 396, 356, HEX.bone, undefined, 22);
  }

  /** where the six photos start when the words arrive: the three just read in a row, three more waiting below the card */
  private gridPos(i: number): [number, number] { return [-262 + (i % 3) * 262, i < 3 ? -130 : 520]; }
  /** illustrative embedding digits (the FAQ: "a string of numbers") */
  private vec(i: number) { return [...[3, 4, 5].map((s) => `.${10 + Math.floor(hash(i, s) * 89)}`), '⋮']; }

  /** E2: the words become numbers too; the nearest photos light up, in a little 3D space the card turns */
  private meaning(c: C, t: number) {
    const T = this.T;
    const u = ease.inOutCubic(clamp((t - T.e2!) / 0.4));
    const ang = 0.7 * Math.sin((t - T.e2! - 0.1) * 1.05) * u, ca = Math.cos(ang), sa = Math.sin(ang);
    /** perspective: [x, y, scale] on the card of a point in the space */
    const P = (x: number, y: number, z: number): [number, number, number] => {
      const zr = x * sa + z * ca, k = 900 / (900 - zr);
      return [(x * ca - z * sa) * k, 40 + (y - 40) * k, k];
    };
    // where each photo lands in the space (the three dogs end up close together)
    const spots: [number, number, number][] = [[70, -70, 70], [-262, -40, -130], [300, 0, 40], [-290, 140, 60], [-92, 150, -170], [140, 140, 110]];
    const isDog = [true, false, true, false, false, true];
    const floor = 250;
    // the floor of the space, so the depth reads
    c.strokeStyle = `rgba(157,191,179,${0.22 * u})`; c.lineWidth = 3;
    const rail = (a: [number, number, number], b: [number, number, number]) => { const p = P(...a), q = P(...b); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };
    for (let x = -360; x <= 360; x += 120) rail([x, floor, -200], [x, floor, 200]);
    for (let z = -200; z <= 200; z += 100) rail([-360, floor, z], [360, floor, z]);
    for (let i = 0; i < 16; i++) {
      const x = -360 + hash(i, 11) * 720, y = -100 + hash(i, 12) * 290, z = (hash(i, 13) - 0.5) * 340;
      if (Math.hypot(x - 180, y - 30) < 210) continue;
      const [px, py, k] = P(x, y, z);
      c.fillStyle = `rgba(157,191,179,${0.25 + 0.3 * clamp((k - 0.8) * 2.5)})`; c.beginPath(); c.arc(px, py, 8 * k * k, 0, TAU); c.fill();
    }
    const lit = K.to(t, T.inW! + 0.04, T.inW! + 0.24), res = clamp((t - T.inW! - 0.08) / 0.28);
    const qs: [number, number, number] = [190, 30, 60], q = P(...qs);
    const place = (i: number): [number, number, number] => {
      const [tx, ty, tz] = spots[i]!, [gx, gy] = this.gridPos(i);
      return P(lerp(gx, tx, u), lerp(gy, ty, u) + Math.sin(t * 2.2 + i * 1.7) * 3 * u, tz * u);
    };
    spots.forEach((_, i) => {
      if (!isDog[i] || lit <= 0) return;
      const [x, y] = place(i);
      c.strokeStyle = HEX.acid; c.lineWidth = 6; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(lerp(q[0], x, lit), lerp(q[1], y, lit)); c.stroke();
    });
    const keys: PhotoKey[] = ['dog0', 'cake', 'dog1', 'grandma', 'snowman', 'dog2'];
    // far ones first; the dogs are drawn last, so they ride over the others
    const byDepth = (ids: number[]) => ids.map((i) => ({ i, k: place(i)[2] })).sort((a, b) => a.k - b.k).map((o) => o.i);
    for (const i of [...byDepth([1, 3, 4]), ...byDepth([0, 2, 5])]) {
      const [x, y, k] = place(i);
      const on = isDog[i] && lit > 0;
      // prints round off into big thumbnails; the matches grow; far ones are smaller and dimmer
      const grow = isDog[i] ? ease.outBack(res) : 0, w0 = i < 3 ? 236 : 228, depth = lerp(1, k, u);
      const w = lerp(w0, 104, u) * (1 + 0.45 * grow) * depth, h = lerp(w0 * 0.75, 104, u) * (1 + 0.45 * grow) * depth, r = lerp(10, w / 2, u);
      if (u > 0) {
        const tz = spots[i]![2] * u, [sx, sy, sk] = P(lerp(this.gridPos(i)[0], spots[i]![0], u), floor, tz);
        c.fillStyle = `rgba(0,0,0,${0.35 * u})`; c.beginPath(); c.ellipse(sx, sy, 40 * sk, 9 * sk, 0, 0, TAU); c.fill();
      }
      c.save(); c.globalAlpha *= (!isDog[i] && lit > 0 ? 1 - 0.55 * lit : 1) * lerp(1, clamp(0.55 + (k - 0.8) * 1.8), u);
      c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, r); c.save(); c.clip();
      const iw = Math.max(w, h * 4 / 3);
      c.drawImage(this.P[keys[i]!], x - iw / 2, y - (iw * 3) / 8, iw, (iw * 3) / 4);
      c.restore();
      c.strokeStyle = on ? HEX.acid : '#FBFDFC'; c.lineWidth = (on ? 9 : 5) * depth; c.stroke();
      c.restore();
    }
    // the words
    const n = Math.floor(clamp((Math.round(t * 30) / 30 - T.typing! + 0.06) / (T.inW! - T.typing! + 0.04)) * QUERY.length + 1e-6);
    this.searchBar(c, -388, -340, 776, 100, QUERY.slice(0, n), t, { glow: n === QUERY.length, size: 46 });
    const drop = ease.inQuad(clamp((t - T.e2! - 0.3) / (T.inW! - T.e2! - 0.3)));
    if (t >= T.e2! + 0.3) {
      const [x, y, k] = P(lerp(130, qs[0], drop), lerp(-240, qs[1], drop), qs[2]);
      c.fillStyle = HEX.signal; c.beginPath(); c.arc(x, y, 24 * k, 0, TAU); c.fill();
      c.strokeStyle = rgba('signal', 0.5); c.lineWidth = 6; c.beginPath(); c.arc(x, y, (38 + 6 * Math.sin(t * 9)) * k, 0, TAU); c.stroke();
      K.popAt(c, t, T.inW! + 0.02, q[0] + 135, q[1] + 115, () => K.pill(c, 'your words', 0, 0, { size: 28, fill: HEX.ink, col: HEX.signal, line: HEX.signal }), 0.24);
    }
    // the idea in words, above the space
    K.label(c, 'similar = close together', -150, -176, 36, { fam: HEAVY, col: HEX.ash, a: clamp((t - T.e2! - 0.35) * 5) });
    this.illu(c, 396, 356);
  }

  /** F1: it groups faces; name one */
  private people(c: C, t: number) {
    const T = this.T;
    K.label(c, 'People', -376, -284, 58, { fam: HEAVY, align: 'left' });
    const who = ['grandma', 'kid', 'dad', 'mom'] as const;
    who.forEach((k, i) => {
      const x = -297 + i * 198, y = -150;
      K.popAt(c, t, T.c5! + 0.08 + i * 0.05, x, y, () => {
        c.save(); c.beginPath(); c.arc(0, 0, 84, 0, TAU); c.clip(); c.drawImage(this.F[k], -92, -84, 184, 184); c.restore();
        c.strokeStyle = i === 0 && t >= T.faces! ? HEX.signal : HEX.graphite; c.lineWidth = i === 0 && t >= T.faces! ? 10 : 4;
        c.beginPath(); c.arc(0, 0, 88, 0, TAU); c.stroke();
      }, 0.28);
      const name = 'Grandma', n = i === 0 ? Math.floor(clamp((Math.round(t * 30) / 30 - T.c5! - 0.3) / 0.3) * name.length + 1e-6) : 0;
      if (n > 0) K.label(c, name.slice(0, n), x, -12, 36, { fam: HEAVY, col: HEX.signal });
      else K.label(c, 'Add a name', x, -13, 30, { fam: MED, col: '#ADCBFA' });
    });
    this.shots.forEach((img, i) => K.popAt(c, t, T.c5! + 0.26 + i * 0.08, -262 + i * 262, 160, () => this.print(c, img, 0, Math.sin(t * 2.6 + i * 2) * 4, 236, (i - 1) * 0.05 + Math.sin(t * 2 + i) * 0.012, { border: 8 }), 0.3));
    K.popAt(c, t, T.c5! + 0.3, 0, 298, () => K.label(c, 'her photos, grouped', 0, 0, 40, { fam: HEAVY, col: HEX.acid }));
    this.illu(c, 396, -300, undefined, undefined, 22);
  }

  /** a map marker: the photo in a round white-rimmed thumbnail (as the app's map shows them) */
  private pinAt(c: C, x: number, y: number, k: PhotoKey) {
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x, y + 4, 44, 11, 0, 0, TAU); c.fill();
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(x, y - 74, 74, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.arc(x, y - 74, 66, 0, TAU); c.clip(); c.drawImage(this.P[k], x - 88, y - 140, 176, 132); c.restore();
  }

  /** F2: your trips on a map */
  private trips(c: C, t: number) {
    const T = this.T;
    c.drawImage(this.map, -CW / 2, -CH / 2, CW, CH);
    const pins: [number, number, PhotoKey, number][] = [[-262, 190, 'mountain', T.f2! + 0.06], [-18, -10, 'city', T.f2! + 0.24], [214, 236, 'beach', T.mapW! - 0.14]];
    for (const [x, y, key_, at] of pins) K.dropAt(c, t, at, 0, 0, () => this.pinAt(c, x, y, key_), 110);
    // count bubbles where many photos share a place (as the app's map groups them)
    const groups: [number, number, number, number][] = [[196, -150, 12, T.f2! + 0.35], [-200, 34, 5, T.mapW! + 0.05]];
    for (const [x, y, count, at] of groups) K.popAt(c, t, at, x, y, () => {
      c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.arc(0, 6, 46, 0, TAU); c.fill();
      c.fillStyle = '#4250AF'; c.beginPath(); c.arc(0, 0, 44, 0, TAU); c.fill();
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 5; c.stroke();
      K.label(c, String(count), 0, 14, 40, { fam: HEAVY, col: '#FFFFFF' });
    });
    K.popAt(c, t, T.f2! + 0.1, -118, -296, () => K.pill(c, 'photos with a location', 0, 0, { size: 40, fill: HEX.ink, col: HEX.bone }));
    this.illu(c, 396, -336);
  }

  private ring(c: C, x: number, y: number, rx: number, ry: number, k: number, col: string = HEX.signal) {
    if (k <= 0) return;
    c.save(); c.strokeStyle = col; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.ellipse(x, y, rx, ry, -0.04, -2.4, -2.4 + clamp(k) * (TAU + 0.25)); c.stroke(); c.restore();
  }

  private starShape(c: C, x: number, y: number, r: number, col: string) {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.44 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
    c.closePath(); c.fill();
  }

  /** G1: the project on GitHub: licence and stars */
  private repo(c: C, t: number) {
    const T = this.T, soft = '#8B949E';
    K.burst(c, t, T.stars!, -286, 170, HEX.ember, 24, 17, 0.9); // behind the text
    // the address and description step back once the count lands, so the stars are the one focal point
    c.save(); c.globalAlpha *= 1 - 0.5 * clamp((t - T.stars! + 0.35) / 0.3);
    c.fillStyle = '#161B22'; c.beginPath(); c.roundRect(-392, -352, 784, 70, 35); c.fill();
    K.label(c, 'github.com/immich-app/immich', 0, -306, 30, { fam: MONO, col: soft });
    K.label(c, 'High performance self-hosted photo', 0, -154, 34, { fam: MED, col: soft });
    K.label(c, 'and video management solution', 0, -110, 34, { fam: MED, col: soft });
    c.restore();
    K.label(c, 'immich-app / immich', 0, -214, 62, { fam: HEAVY, col: '#E6EDF3' });
    c.fillStyle = '#30363D'; c.fillRect(-392, -72, 784, 3);
    K.label(c, 'License', -376, -2, 36, { fam: BOLD, col: soft, align: 'left' });
    K.pill(c, 'AGPL-3.0', 120, -14, { size: 52, fill: '#161B22', col: HEX.acid, line: HEX.acid });
    // the count lands as "120,000+" ends (on "GitHub"), so no half-rolled number is held on screen
    const r0 = T.c6!;
    const n = Math.round(STARS_K * ease.outCubic(clamp((Math.round(t * 30) / 30 - r0) / (T.github! - r0))));
    this.starShape(c, -286, 170, 82 * (1 + 0.1 * Math.max(0, 1 - Math.abs(t - T.stars!) / 0.2)), HEX.ember);
    K.label(c, `${n}k${n === STARS_K ? '+' : ''}`, 112, 224, 152, { fam: HEAVY, col: '#E6EDF3' });
    K.label(c, 'GitHub stars · as of 24 Dec 2026', 0, 302, 32, { fam: MED, col: soft });
    this.ring(c, 112, 168, 262, 96, K.to(t, T.stars! + 0.05, T.stars! + 0.45), HEX.ember);
    K.label(c, 'ILLUSTRATION · not affiliated with GitHub', 396, 356, 26, { col: soft, align: 'right' });
  }

  /** G2: version 4 just arrived: one hero, stamped on "version 4" */
  private release(c: C, t: number) {
    const T = this.T;
    K.burst(c, t, T.version! + 0.14, 0, -40, HEX.bone, 40, 23, 1.4);
    K.label(c, 'just released', 0, -266, 58, { fam: HEAVY, col: HEX.ink });
    // the outline waits for the number
    c.save(); c.globalAlpha *= 1 - clamp((t - T.version!) / 0.1);
    c.strokeStyle = 'rgba(11,31,28,0.55)'; c.lineWidth = 7; c.font = font(HEAVY, 220); c.textAlign = 'center'; c.strokeText('v4.0', 0, 40);
    c.restore();
    K.stamp(c, t, T.version!, 'v4.0', 0, -36, { col: HEX.bone, fill: HEX.ink, size: 210, rot: -0.04, from: 1.15 });
    K.label(c, '18 December 2026', 0, 172, 48, { fam: BOLD, col: HEX.ink });
    K.popAt(c, t, T.four! + 0.12, -222, 272, () => K.pill(c, 'passkeys', 0, 0, { size: 40, fill: HEX.bone, col: HEX.ink }));
    K.popAt(c, t, T.four! + 0.2, 136, 272, () => K.pill(c, 'bulk tag editing', 0, 0, { size: 40, fill: HEX.bone, col: HEX.ink }));
  }

  private drive(c: C, x: number, y: number, s: number, col: string) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = col; c.beginPath(); c.roundRect(-50, -34, 100, 68, 12); c.fill();
    c.fillStyle = HEX.bone; c.beginPath(); c.roundRect(-34, -18, 68, 12, 6); c.fill();
    c.fillStyle = HEX.acid; c.beginPath(); c.arc(28, 16, 7, 0, TAU); c.fill();
    c.restore();
  }

  /** H: the catch */
  private catchCard(c: C, t: number) {
    const T = this.T, ink = HEX.ink;
    K.stamp(c, t, T.catch!, 'THE CATCH', 0, -296, { col: HEX.signal, fill: HEX.ink, size: 76, rot: -0.05, from: 1.3 });
    this.server(c, -6, -92, 1.02, t, t >= T.its! - 0.2 ? 1 : 0);
    K.popAt(c, t, T.catch! + 0.2, 0, 62, () => K.pill(c, 'always on · 6 GB+ RAM', 0, 0, { size: 40, fill: HEX.ink, col: HEX.bone }));
    // 3-2-1 (F21): three drives, one of them off-site
    K.popAt(c, t, T.its!, 0, 222, () => {
      c.fillStyle = 'rgba(11,31,28,0.10)'; c.beginPath(); c.roundRect(-380, -110, 760, 236, 30); c.fill();
      K.label(c, 'back it up: 3-2-1', 0, -40, 58, { fam: HEAVY, col: ink });
    });
    // the drives light up one by one on "back it up"
    const on = [T.back!, T.it!, T.up!];
    for (const i of [0, 1, 2]) K.popAt(c, t, T.yours! + 0.1 + i * 0.12, -190 + i * 190, 268, () => {
      const lit = K.to(t, on[i]! - 0.04, on[i]! + 0.12), flash = Math.sin(Math.PI * clamp((t - on[i]!) / 0.35));
      if (flash > 0) { c.fillStyle = `rgba(94,230,168,${0.45 * flash})`; c.beginPath(); c.arc(0, 0, 70 + 14 * flash, 0, TAU); c.fill(); }
      this.drive(c, 0, 0, 1.05 * (1 + 0.08 * flash), i === 2 ? HEX.signal : HEX.ink2);
      if (lit < 1) { c.fillStyle = `rgba(36,59,53,${1 - lit})`; c.beginPath(); c.arc(29, 17, 8, 0, TAU); c.fill(); }
      if (i === 2) {
        c.strokeStyle = ink; c.lineWidth = 8; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-70, -30); c.lineTo(0, -58); c.lineTo(70, -30); c.stroke();
        K.label(c, '1 off-site', 0, 70, 30, { fam: HEAVY, col: ink });
      }
    }, 0.28);
    // "back it up": a red stroke under it
    const u = K.to(t, T.back!, T.back! + 0.35);
    if (u > 0) {
      c.strokeStyle = HEX.blood; c.lineWidth = 11; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-258, 200); c.quadraticCurveTo(-258 + 258 * u, 190, -258 + 516 * u, 197); c.stroke();
    }
  }

  /** I: the question */
  private cta(c: C, t: number) {
    const T = this.T;
    const tries: [string, PhotoKey, number, number][] = [['birthday cake', 'cake', -240, T.what!], ['beach day', 'beach', 22, T.search!], ['first snow', 'snowman', 262, T.first! - 0.1]];
    // each answer brings back its photo
    tries.forEach(([, k, x, at], i) => K.popAt(c, t, at, x, -190, () => this.print(c, this.P[k], 0, Math.sin(t * 2.4 + i * 2) * 4, 208, (i - 1) * 0.06, { border: 9 }), 0.34));
    const at = T.first! + 0.35, s = 'first snow';
    const typed = s.slice(0, Math.floor(clamp((Math.round(t * 30) / 30 - at) / (s.length / 18)) * s.length + 1e-6));
    this.searchBar(c, -388, -48, 776, 102, typed, t, { light: true, size: 46 });
    tries.forEach(([label, , x, at_]) => K.popAt(c, t, at_, x, 132, () => K.pill(c, label, 0, 0, { size: 32, fill: HEX.ink, col: HEX.bone })));
    this.illu(c, 396, -336, HEX.ink, 'rgba(11,31,28,0.08)');
  }

  // ------------------------------------------------------------------------------------------ the helper
  private actor(t: number): K.NutPose & { item: string } {
    const T = this.T, L = 150, R = 806;
    // each hop sits inside a card swap (those half seconds get 16 samples)
    const hops: [number, number, number, number, number][] = [
      [T.c1! + 0.02, T.c1! + 0.34, L, R, 120],
      [T.c2! + 0.02, T.c2! + 0.34, R, L, 120],
      [T.c3! + 0.02, T.c3! + 0.34, L, R, 120],
      [T.c4! + 0.02, T.c4! + 0.34, R, L, 120],
      [T.c5! + 0.02, T.c5! + 0.34, L, R, 120],
      [T.c6! + 0.02, T.c6! + 0.34, R, L, 120],
      [T.c7! + 0.02, T.c7! + 0.34, L, R, 120],
      [T.c8! + 0.02, T.c8! + 0.34, R, L, 120],
      [T.loop! + 0.0, T.loop! + 0.2, L, L, 90],
    ];
    let p: Partial<K.NutPose> = { x: L, y: FL, ...K.bounce(t, 137, 0.12) };
    for (const [t0, t1, a, b, h] of hops) {
      if (t < t0 - 0.1) break;
      p = K.hop(t, t0, t1, [a, FL], [b, FL], h);
      if (t > t1 + 0.22) p = { x: b, y: FL, ...K.bounce(t, 137, 0.12) };
    }
    // small joy jumps on the payoffs
    for (const [j, h] of [[T.dogs! + 0.3, 46], [T.describe! + 0.45, 40], [T.stars!, 46], [T.four!, 60]] as const) {
      if (t > j - 0.1 && t < j + 0.6) p = { ...p, ...K.hop(t, j, j + 0.28, [p.x!, FL], [p.x!, FL], h) };
    }
    let armL = -0.6, armR = -0.6, mood: K.Mood = 'idle', look: [number, number] = [0.6, -0.6], item = '', tilt = p.tilt ?? 0;
    const home = t < T.c1! || t >= T.loop!;
    if (home) { item = 'glass'; armR = 0.2; armL = -0.5; look = [0.9, -0.7]; mood = t > T.dogs! + 0.3 && t < T.c1! ? 'happy' : 'idle'; }
    else if (t < T.c2!) { armL = 1.05; look = [-0.9, -0.8]; mood = 'happy'; }
    else if (t < T.c3!) { armR = t > T.free! ? 1.15 : -0.3; look = [0.9, -0.8]; mood = t > T.server! - 0.2 ? 'happy' : 'idle'; }
    else if (t < T.c4!) { armL = t > T.backup! - 0.1 ? 1.0 : 0.1; look = [-0.9, -0.8]; mood = t > T.d2! + 0.8 ? 'happy' : 'idle'; }
    else if (t < T.c5!) { item = t < T.e2! ? 'glass' : ''; armR = t < T.e2! ? 0.8 : t > T.inW! ? 1.2 : -0.4; armL = t > T.inW! ? 1.2 : -0.6; look = [0.8, -0.9]; mood = t > T.inW! + 0.1 ? 'happy' : t > T.e2! ? 'wow' : 'idle'; }
    else if (t < T.c6!) { item = t > T.f2! ? 'pin' : ''; armL = 0.9; look = [-0.9, -0.9]; mood = 'happy'; }
    else if (t < T.c7!) { item = 'star'; armR = t < T.g2! ? 0.2 : 0.95; look = [0.9, -0.8]; mood = t > T.stars! ? 'happy' : 'wow'; }
    else if (t < T.c8!) { item = 'drive'; armR = 0.5; armL = -0.6; look = [-0.9, -0.9]; mood = 'serious'; if (t > T.back!) tilt += 0.06 * Math.sin((t - T.back!) * 20) * Math.exp(-(t - T.back!) * 4); }
    else { armR = 1.1; armL = -0.2; look = [0.7, -0.9]; mood = 'happy'; }
    const pose = { ...(p as K.NutPose), armL, armR, mood, look, tilt, item, s: 1.04 };
    // a coin flip for "version 4", a head shake for the catch, and a still pose where the loop closes
    const flip = clamp((t - T.four!) / 0.42);
    if (flip > 0 && flip < 1) pose.sx = (pose.sx ?? 1) * Math.cos(TAU * ease.inOutQuad(flip));
    if (t > T.catch! && t < T.c8!) pose.x += 14 * Math.sin((t - T.catch!) * 30) * Math.exp(-(t - T.catch!) * 6);
    if (t >= T.loop! + 0.42) { pose.sx = 1; pose.sy = 1; }
    return pose;
  }

  private prop(c: C, p: K.NutPose & { item: string }) {
    if (!p.item) return;
    const side = p.item === 'pin' ? -1 : 1;
    const [hx, hy] = K.handAt(p, side);
    c.save(); c.translate(hx, hy); c.rotate(p.tilt ?? 0);
    if (p.item === 'glass') {
      c.strokeStyle = '#7C4A05'; c.lineWidth = 15; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(20, -24); c.stroke();
      c.fillStyle = 'rgba(190,240,255,0.35)'; c.beginPath(); c.arc(42, -52, 36, 0, TAU); c.fill(); c.strokeStyle = HEX.bone; c.lineWidth = 10; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 5; c.beginPath(); c.arc(42, -52, 24, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
    } else if (p.item === 'pin') {
      c.fillStyle = HEX.signal; c.beginPath(); c.moveTo(0, 0); c.lineTo(-24, -44); c.lineTo(24, -44); c.closePath(); c.fill(); c.beginPath(); c.arc(0, -60, 28, 0, TAU); c.fill();
      c.fillStyle = HEX.bone; c.beginPath(); c.arc(0, -60, 11, 0, TAU); c.fill();
    } else if (p.item === 'star') {
      this.starShape(c, 6, -30, 40, HEX.ember);
    } else {
      this.drive(c, 14, -26, 0.9, HEX.ink2);
    }
    c.restore();
  }

  // ------------------------------------------------------------------------------------------ frame
  private tones(): K.Tone[] {
    const T = this.T;
    return [
      { from: 0, col: '#0B1F1C' }, { from: T.c1!, col: '#1F4E43' }, { from: T.c2!, col: '#0B1F1C' }, { from: T.c2b!, col: '#24594C', soft: true },
      { from: T.c3!, col: '#0E2A25' }, { from: T.d2!, col: '#2C6255', soft: true }, { from: T.c4!, col: '#0E2A25', soft: true }, { from: T.e2!, col: '#24594C', soft: true },
      { from: T.c5!, col: '#0E2A25', soft: true }, { from: T.f2!, col: '#24594C', soft: true }, { from: T.c6!, col: '#0B1F1C' }, { from: T.g2!, col: '#12332D', soft: true },
      { from: T.c7!, col: '#14302A' }, { from: T.c8!, col: '#2C6255' }, { from: T.loop!, col: '#0B1F1C' },
    ];
  }

  /** the whole camera roll, scrolling behind every card (strong on the hook); two whole walls per loop, so the seam holds */
  private hookWall(c: C, t: number) {
    const T = this.T;
    const a = t < T.c1! ? 0.3 : t < T.c1! + K.PUSH ? lerp(0.3, 0.1, (t - T.c1!) / K.PUSH) : t >= T.loop! ? lerp(0.1, 0.3, clamp((t - T.loop!) / K.PUSH)) : 0.1;
    const off = (-t * 2 * WALL_H) / this.dur, y = ((off % WALL_H) + WALL_H) % WALL_H;
    c.save(); c.globalAlpha = a;
    c.drawImage(this.wallImg, 0, y - WALL_H); c.drawImage(this.wallImg, 0, y);
    c.restore();
    // a dark band keeps the caption clear of the prints
    const g = c.createLinearGradient(0, 270, 0, 480);
    g.addColorStop(0, 'rgba(5,16,13,0)'); g.addColorStop(0.3, 'rgba(5,16,13,0.66)'); g.addColorStop(0.72, 'rgba(5,16,13,0.66)'); g.addColorStop(1, 'rgba(5,16,13,0)');
    c.fillStyle = g; c.fillRect(0, 270, W, 210);
  }

  /** soft lights far behind everything, drifting in whole cycles so the loop holds */
  private bokeh(c: C, t: number) {
    const u = (t / this.dur) * TAU, cols = [HEX.signal, HEX.acid, HEX.ember];
    for (let i = 0; i < 10; i++) {
      const x = hash(i, 71) * W + 70 * Math.sin(u * (1 + (i % 3)) + i), y = hash(i, 72) * H + 90 * Math.cos(u * (1 + (i % 2)) + i * 2);
      const r = 60 + 130 * hash(i, 73), col = cols[i % 3]!;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, hexA(col, 0.16)); g.addColorStop(0.72, hexA(col, 0.09)); g.addColorStop(1, hexA(col, 0));
      c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }

  /** out-of-focus prints close to the lens: they drift, and each card swap drags them past (parallax) */
  private foreground(c: C, t: number) {
    const u = (t / this.dur) * TAU, T = this.T;
    const kick = [T.c1!, T.c2!, T.c3!, T.c4!, T.c5!, T.c6!, T.c7!, T.c8!, T.loop!].reduce((m, s) => Math.max(m, Math.sin(Math.PI * clamp((t - s) / K.PUSH))), 0);
    const spots = [[30, 185, -0.22, 1], [1160, 780, 0.2, 1.3], [55, 1712, 0.16, 1.5], [1025, 1800, -0.12, 1.15]] as const;
    spots.forEach(([x, y, rot, near], i) => {
      c.save(); c.globalAlpha = 0.85;
      c.translate(x + 48 * Math.sin(u * 3 + i * 1.7) - 90 * near * kick, y + 40 * Math.cos(u * 2 + i * 2.3));
      c.rotate(rot + 0.05 * Math.sin(u * 2 + i) - 0.12 * near * kick);
      c.drawImage(this.fore[i]!, -210, -170);
      c.restore();
    });
  }

  override draw(c: C, f: Frame) {
    const t = f.t, T = this.T;
    K.backdrop(c, t, W, H, this.tones(), this.dur, [T.c1!, T.c2!, T.c3!, T.c4!, T.c5!, T.c6!, T.c7!, T.c8!, T.loop!]);
    this.bokeh(c, t);
    this.hookWall(c, t);
    this.wrap(c, t, 0, T.c1!, '#12332D', () => this.hook(c, t));
    this.wrap(c, t, T.c1!, T.c2!, '#F5FAF6', () => this.nameCard(c, t));
    this.wrap(c, t, T.c2!, T.c3!, '#12332D', () => this.phases(c, t, T.c2b!, () => this.library(c, t), () => this.home(c, t), '#1B463C'));
    this.wrap(c, t, T.c3!, T.c4!, '#BDEFD9', () => this.phases(c, t, T.d2!, () => this.backupScreen(c, t), () => this.upload(c, t), '#BDEFD9'), { exit: 'fade' });
    this.wrap(c, t, T.c4!, T.c5!, '#F5FAF6', () => this.phases(c, t, T.e2!, () => this.reading(c, t), () => this.meaning(c, t), '#071A16'), { enter: 'below', exit: 'fade' });
    this.wrap(c, t, T.c5!, T.c6!, '#12332D', () => this.phases(c, t, T.f2!, () => this.people(c, t), () => this.trips(c, t)), { enter: 'zoom' });
    // the repo card flips over into the release, and stays put while the catch drops over it
    this.wrap(c, t, T.c6!, T.c7!, '#0D1117', () => {
      if (t < T.g2!) return this.repo(c, t);
      c.fillStyle = HEX.signal; c.fillRect(-CW / 2 - 20, -CH / 2 - 20, CW + 40, CH + 40);
      this.release(c, t);
    }, { flipAt: T.g2!, cover: T.c7! });
    this.wrap(c, t, T.c7!, T.c8!, '#FFCB47', () => this.catchCard(c, t), { enter: 'drop' });
    this.wrap(c, t, T.c8!, T.loop!, '#F5FAF6', () => this.cta(c, t));
    this.wrap(c, t, T.loop!, 999, '#12332D', () => this.hook(c, 0));
    // the match cut: the first dog the search found flies on to the name card, following that card's settle
    if (t >= T.c1! && t < T.c1! + FLIGHT) {
      const fu = (t - T.c1!) / FLIGHT, e = ease.inOutCubic(fu), z0 = 1.04, z1 = this.zoomAt(t, T.c1!, T.c2!);
      const settle = t > T.c1! + K.PUSH ? 0.85 * this.settle(t, T.c1!) : 0, [sx, sy] = this.sway(t);
      this.print(c, this.P.dog0, sx + lerp(CX - 262 * z0, CX + settle, e), sy + lerp(CY + 196 * z0, CY + 224 * z1, e) - Math.sin(Math.PI * e) * 160, lerp(214 * z0, 312 * z1, e), lerp(-0.07, -0.035, e), { border: lerp(10, 13, e), ring: fu < 0.35 ? HEX.acid : undefined });
    }
    K.bench(c, t, {
      teaser: '', name: 'Immich · free', licence: 'AGPL-3.0', reveal: -1, reset: T.loop! + 0.2,
      mark: (cc, x, y, s) => { cc.fillStyle = '#FBFDFC'; cc.beginPath(); cc.arc(x, y, s * 1.18, 0, TAU); cc.fill(); this.flower(cc, x, y, s); },
    });
    const a = this.actor(t);
    K.nut(c, t, a);
    this.prop(c, a);
    subscribe(c, t, T.c8! + 0.1, T.loop! - 0.2, { x: CX, y: 1132, s: 0.7 });
    this.foreground(c, t);
    // the outgoing caption leaves before the catch card falls across it
    if (!(t >= T.c7! && t < snap(T.catchLine! - 0.05))) K.drawPhrases(c, t, this.caps);
  }

  override post(_f: Frame): PostOverrides {
    return { bloom: 0.12, bloomThreshold: 0.95, vignette: 0.18, grain: 0.022, ca: 0, halation: 0.05 };
  }
}
