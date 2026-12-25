// The "photos" of the Immich video: every picture is drawn here (no real photos, no real people).
// One atlas of 64 tiles (16 subjects x 4 variants, 4:3 with a white photo border) feeds the 3D cards;
// drawScene() draws the same subject at any size for the hero cards and the face circles.
import { TAU, hash, clamp } from '@engine/util';
import { F, font } from '@engine/type';

type C = CanvasRenderingContext2D;

export const KINDS = ['dogsnow', 'snowman', 'tree', 'cake', 'grandma', 'dad', 'mom', 'kid', 'beach', 'mountain', 'city', 'food', 'fireworks', 'sunset', 'cat', 'sign'] as const;
export type Kind = (typeof KINDS)[number];
export const K = Object.fromEntries(KINDS.map((k, i) => [k, i])) as Record<Kind, number>;
export const ATLAS_COLS = 8, ATLAS_ROWS = 8, TILE_W = 256, TILE_H = 192, BORDER = 8;

const grad = (c: C, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [s, col] of stops) g.addColorStop(s, col);
  return g;
};
const circ = (c: C, x: number, y: number, r: number, col: string | CanvasGradient) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const ell = (c: C, x: number, y: number, rx: number, ry: number, col: string, rot = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); };
const rect = (c: C, x: number, y: number, w: number, h: number, col: string | CanvasGradient) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const rr = (c: C, x: number, y: number, w: number, h: number, r: number, col: string | CanvasGradient) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const tri = (c: C, pts: number[], col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0]!, pts[1]!); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!); c.closePath(); c.fill(); };

function snowfall(c: C, n: number, seed: number) {
  for (let i = 0; i < n; i++) circ(c, hash(i, seed, 1) * 240, hash(i, seed, 2) * 176, 0.8 + 1.8 * hash(i, seed, 3), `rgba(255,255,255,${0.55 + 0.4 * hash(i, seed, 4)})`);
}

/** a friendly dog sitting, facing us; (x, y) = between the front paws */
function dog(c: C, x: number, y: number, s: number, coat: string, dark: string, spots: boolean, scarf: string) {
  c.save(); c.translate(x, y); c.scale(s, s);
  ell(c, 0, 4, 42, 7, 'rgba(40,60,90,0.25)');
  ell(c, 26, -18, 9, 24, coat, 0.7); // tail
  ell(c, 0, -30, 30, 32, coat); // body
  ell(c, 0, -24, 17, 22, '#fbf4e8'); // chest
  rr(c, -20, -24, 14, 26, 7, coat); rr(c, 6, -24, 14, 26, 7, coat);
  ell(c, -13, 2, 10, 6, coat); ell(c, 13, 2, 10, 6, coat);
  ell(c, -24, -78, 10, 20, dark, 0.45); ell(c, 24, -78, 10, 20, dark, -0.45); // ears
  circ(c, 0, -72, 26, coat); // head
  if (spots) { circ(c, -12, -82, 9, dark); circ(c, 14, -40, 8, dark); }
  ell(c, 0, -62, 14, 11, '#fbf4e8'); // muzzle
  ell(c, 0, -67, 6, 4.5, '#241a14');
  circ(c, -10, -78, 4, '#1d1510'); circ(c, 10, -78, 4, '#1d1510');
  circ(c, -8.8, -79.4, 1.3, '#fff'); circ(c, 11.2, -79.4, 1.3, '#fff');
  c.strokeStyle = '#241a14'; c.lineWidth = 1.6; c.beginPath(); c.arc(-4, -60, 4.5, 0.2, Math.PI - 0.6); c.arc(4, -60, 4.5, 0.6, Math.PI - 0.2); c.stroke();
  ell(c, 1, -55, 3.5, 5, '#ff7b86'); // tongue
  rr(c, -20, -51, 40, 9, 4.5, scarf); rr(c, 8, -48, 10, 24, 4, scarf);
  c.restore();
}

/** a cartoon person, head and shoulders; (x, y) = bottom centre */
function person(c: C, x: number, y: number, s: number, o: { skin: string; hair: string; top: string; kind: 'grandma' | 'dad' | 'mom' | 'kid'; smile?: number }) {
  c.save(); c.translate(x, y); c.scale(s, s);
  // shoulders
  c.fillStyle = o.top; c.beginPath(); c.moveTo(-56, 0); c.bezierCurveTo(-52, -38, -30, -48, 0, -48); c.bezierCurveTo(30, -48, 52, -38, 56, 0); c.closePath(); c.fill();
  rr(c, -9, -62, 18, 18, 6, o.skin);
  if (o.kind === 'mom') { rr(c, -36, -112, 72, 76, 30, o.hair); }
  circ(c, 0, -88, 30, o.skin); // head
  if (o.kind === 'grandma') {
    circ(c, 0, -124, 13, o.hair); // bun
    c.fillStyle = o.hair; c.beginPath(); c.arc(0, -92, 32, Math.PI * 0.98, Math.PI * 2.02); c.quadraticCurveTo(14, -104, 0, -106); c.quadraticCurveTo(-14, -104, -32, -92); c.fill();
    c.strokeStyle = '#5b4a3a'; c.lineWidth = 2.6;
    for (const ex of [-12, 12]) { c.beginPath(); c.arc(ex, -88, 9, 0, TAU); c.stroke(); }
    c.beginPath(); c.moveTo(-3, -88); c.lineTo(3, -88); c.stroke();
  } else if (o.kind === 'dad') {
    c.fillStyle = o.hair; c.beginPath(); c.arc(0, -94, 31, Math.PI, TAU); c.quadraticCurveTo(10, -102, -31, -94); c.fill();
    c.beginPath(); c.moveTo(-27, -84); c.bezierCurveTo(-26, -50, 26, -50, 27, -84); c.bezierCurveTo(14, -70, -14, -70, -27, -84); c.fill(); // beard
  } else if (o.kind === 'mom') {
    c.fillStyle = o.hair; c.beginPath(); c.arc(0, -92, 32, Math.PI * 1.05, Math.PI * 1.95); c.quadraticCurveTo(0, -110, -30, -100); c.fill();
    circ(c, -31, -80, 3.5, '#ffd166'); circ(c, 31, -80, 3.5, '#ffd166');
  } else {
    c.fillStyle = o.hair; c.beginPath(); c.arc(0, -96, 30, Math.PI, TAU); c.fill();
    rr(c, -33, -106, 66, 14, 7, '#ff5d6c'); circ(c, 0, -122, 9, '#f7f2e8'); // beanie
    for (let i = 0; i < 6; i++) circ(c, (i < 3 ? -18 : 12) + (i % 3) * 4, -80 + (i % 2) * 3, 1.3, '#c27a55');
  }
  circ(c, -12, -88, 3.2, '#2a1e16'); circ(c, 12, -88, 3.2, '#2a1e16');
  circ(c, -17, -76, 5, 'rgba(255,110,110,0.28)'); circ(c, 17, -76, 5, 'rgba(255,110,110,0.28)');
  c.strokeStyle = o.kind === 'dad' ? '#fff4ea' : '#7a3b2e'; c.lineWidth = 3; c.lineCap = 'round';
  c.beginPath(); c.arc(0, -78, 9 + 2 * (o.smile ?? 0), 0.18 * Math.PI, 0.82 * Math.PI); c.stroke();
  c.restore();
}

function pine(c: C, x: number, y: number, h: number, col: string) {
  for (let i = 0; i < 3; i++) { const w = h * (0.34 + 0.12 * i), yy = y - h + (i + 1) * h * 0.3; tri(c, [x - w, yy, x, y - h + i * h * 0.25, x + w, yy], col); }
  rect(c, x - h * 0.05, y - h * 0.1, h * 0.1, h * 0.12, '#4a3322');
}

/** Draw subject `kind`, variant `v`, into the rect (x, y, w, h). Subjects are laid out on a 240 x 176 stage. */
export function drawScene(c: C, kind: number, v: number, x: number, y: number, w: number, h: number) {
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.translate(x, y); c.scale(w / 240, h / 176);
  const seed = kind * 31 + v * 7;
  const pick = <T>(a: T[]) => a[v % a.length]!;
  switch (KINDS[kind]) {
    case 'dogsnow': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 0, 120, pick([[[0, '#6f9fd8'], [1, '#cfe3f7']], [[0, '#8c7fc4'], [1, '#f3d3df']], [[0, '#4d6fa8'], [1, '#a9c6ea']], [[0, '#7fb3c9'], [1, '#e8f4f7']]] as [number, string][][])));
      // four different photos, not one sticker: a sitting dog, a close-up, a dog far off by a cabin, two dogs
      if (v === 0) {
        pine(c, 34, 108, 62, '#2f5b4d'); pine(c, 200, 100, 48, '#3b6d5a');
        ell(c, 60, 176, 190, 62, '#e9f1fb'); ell(c, 210, 180, 150, 66, '#fbfdff');
        dog(c, 118, 158, 1.0, '#e0a95f', '#b97f3c', false, '#e5484d');
      } else if (v === 1) {
        for (let i = 0; i < 6; i++) pine(c, 14 + i * 44, 96 + 8 * hash(i, 5), 30 + 14 * hash(i, 6), '#3b6d5a');
        ell(c, 120, 190, 210, 58, '#f4f8fd');
        dog(c, 128, 222, 1.95, '#8a5a34', '#5d3a20', false, '#3e63dd');
      } else if (v === 2) {
        rect(c, 24, 74, 56, 42, '#7b4a2b'); tri(c, [16, 76, 52, 46, 88, 76], '#f4f8fd'); rect(c, 46, 92, 14, 24, '#4a2e1c'); rect(c, 30, 86, 11, 10, '#ffd77a');
        pine(c, 214, 108, 70, '#2f5b4d'); pine(c, 190, 104, 44, '#3b6d5a');
        ell(c, 70, 182, 200, 72, '#e9f1fb'); ell(c, 196, 188, 160, 68, '#fbfdff');
        for (let i = 0; i < 7; i++) ell(c, 92 + i * 11, 168 - i * 4 + (i % 2) * 5, 3.4, 2.2, '#c4d5ea');
        dog(c, 168, 140, 0.62, '#f4f0ea', '#3a3238', true, '#e5484d');
      } else {
        pine(c, 210, 96, 54, '#3b6d5a'); pine(c, 22, 100, 40, '#2f5b4d');
        ell(c, 120, 186, 220, 60, '#f4f8fd');
        dog(c, 78, 160, 0.86, '#2f2b30', '#1b181c', false, '#ffb224');
        dog(c, 164, 164, 0.74, '#e0a95f', '#b97f3c', false, '#3e63dd');
      }
      snowfall(c, 46, seed);
      break;
    }
    case 'snowman': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 0, 176, [[0, pick(['#0f1d44', '#1b2a5c', '#23134a', '#0d2538'])], [1, '#425b95']]));
      for (let i = 0; i < 26; i++) circ(c, hash(i, seed) * 240, hash(i, seed, 2) * 70, 0.9, '#fff');
      circ(c, 196, 34, 17, '#fdf3c8');
      ell(c, 120, 190, 190, 46, '#dfeafc');
      const x0 = pick([100, 130, 118, 92]);
      circ(c, x0, 128, 34, '#f4f8ff'); circ(c, x0, 86, 25, '#fbfdff'); circ(c, x0, 52, 18, '#ffffff');
      circ(c, x0 - 6, 47, 2.6, '#1c1c22'); circ(c, x0 + 6, 47, 2.6, '#1c1c22');
      tri(c, [x0, 53, x0 + 20, 57, x0, 59], '#ff8c1a');
      rr(c, x0 - 20, 66, 40, 8, 4, pick(['#e5484d', '#3ecf8e', '#ffb224', '#e5484d'])); rr(c, x0 + 8, 68, 9, 24, 4, pick(['#e5484d', '#3ecf8e', '#ffb224', '#e5484d']));
      rect(c, x0 - 18, 30, 36, 6, '#22232b'); rect(c, x0 - 12, 12, 24, 20, '#22232b'); rect(c, x0 - 12, 25, 24, 5, '#e5484d');
      for (const dy of [82, 94, 120]) circ(c, x0, dy, 2.8, '#1c1c22');
      snowfall(c, 30, seed + 3);
      break;
    }
    case 'tree': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 240, 176, [[0, pick(['#3a1418', '#2a1a3d', '#3b2412', '#18302e'])], [1, '#120a10']]));
      rect(c, 0, 140, 240, 36, '#4b2e1d');
      circ(c, 40 + 20 * v, 40, 60, 'rgba(255,190,90,0.18)');
      const tx = pick([120, 100, 140, 116]);
      for (let i = 0; i < 4; i++) tri(c, [tx - 30 - i * 14, 62 + i * 26, tx, 14 + i * 22, tx + 30 + i * 14, 62 + i * 26], i % 2 ? '#1f6b47' : '#238356');
      tri(c, [tx, 2, tx + 4, 12, tx + 14, 13, tx + 6, 19, tx + 9, 29, tx, 23, tx - 9, 29, tx - 6, 19, tx - 14, 13, tx - 4, 12], '#ffd45c');
      for (let i = 0; i < 22; i++) {
        const u = hash(i, seed, 5), yy = 44 + u * 90, half = 16 + (yy - 40) * 0.55;
        const xx = tx + (hash(i, seed, 6) - 0.5) * half * 1.5;
        circ(c, xx, yy, 4, ['#ff5d6c', '#ffd166', '#7c9bff', '#f7f2e8'][i % 4]!);
        circ(c, xx, yy, 9, 'rgba(255,220,150,0.16)');
      }
      rr(c, tx - 70, 140, 30, 24, 3, '#e5484d'); rect(c, tx - 57, 140, 5, 24, '#ffd166');
      rr(c, tx + 42, 134, 34, 30, 3, '#3e63dd'); rect(c, tx + 57, 134, 5, 30, '#f7f2e8');
      break;
    }
    case 'cake': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 0, 176, [[0, pick(['#ffd8c2', '#d7e7ff', '#e9ffd9', '#ffe3f1'])], [1, pick(['#ff9f80', '#9fb6ff', '#a8e6a3', '#ff9ccf'])]]));
      for (let i = 0; i < 40; i++) { c.save(); c.translate(hash(i, seed, 1) * 240, hash(i, seed, 2) * 110); c.rotate(hash(i, seed, 3) * 6); rect(c, -3, -1.5, 6, 3, ['#ff5d6c', '#ffb224', '#3e63dd', '#2eb67d'][i % 4]!); c.restore(); }
      rect(c, 0, 138, 240, 38, '#7a4b36');
      // different framings: the whole cake, a close-up, a tiered cake with balloons, cupcakes
      const candle = (cx: number, top: number, h: number, col: string) => { rect(c, cx - 2.5, top, 5, h, col); circ(c, cx, top - 8, 10, 'rgba(255,200,80,0.35)'); ell(c, cx, top - 7, 3.5, 6.5, '#ffb224'); ell(c, cx, top - 5, 1.8, 3.2, '#fff3c4'); };
      const cake = (x: number, y: number, w: number, h: number, col: string) => {
        rr(c, x - w / 2, y - h, w, h, 10, col); rr(c, x - w / 2, y - h - 6, w, 16, 8, '#fff6ee');
        for (let i = 0; i < Math.floor(w / 14); i++) rr(c, x - w / 2 + 4 + i * 13.6, y - h + 4, 9, 9 + 6 * hash(i, seed), 4, '#fff6ee');
      };
      if (v === 0) {
        ell(c, 120, 140, 74, 11, '#e8e2da'); cake(120, 140, 124, 44, '#8b4a2f');
        for (let i = 0; i < 3; i++) candle(103 + i * 17, 66, 24, ['#3e63dd', '#ff5d6c', '#2eb67d'][i]!);
      } else if (v === 1) {
        ell(c, 120, 186, 150, 18, '#e8e2da'); cake(120, 190, 230, 100, '#f4c1d1');
        for (let i = 0; i < 4; i++) candle(66 + i * 36, 46, 40, ['#3e63dd', '#ff5d6c', '#2eb67d', '#ffb224'][i]!);
        for (let i = 0; i < 9; i++) circ(c, 30 + i * 22, 130 + 10 * (i % 2), 5, '#e5484d');
      } else if (v === 2) {
        for (const [bx, by, col] of [[34, 40, '#ff5d6c'], [62, 66, '#7c9bff'], [206, 46, '#ffd166']] as const) { c.strokeStyle = 'rgba(60,60,80,0.5)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(bx, by + 20); c.quadraticCurveTo(bx + 6, by + 50, bx - 4, by + 92); c.stroke(); ell(c, bx, by, 16, 20, col); }
        ell(c, 130, 140, 70, 10, '#e8e2da'); cake(130, 140, 116, 32, '#f7e3a1'); cake(130, 108, 78, 30, '#f7e3a1');
        for (let i = 0; i < 2; i++) candle(118 + i * 24, 54, 20, ['#3e63dd', '#ff5d6c'][i]!);
      } else {
        for (let i = 0; i < 3; i++) {
          const x = 60 + i * 60;
          c.fillStyle = ['#b0433a', '#3f5ea8', '#2f7d6b'][i]!; c.beginPath(); c.moveTo(x - 24, 112); c.lineTo(x + 24, 112); c.lineTo(x + 18, 140); c.lineTo(x - 18, 140); c.closePath(); c.fill();
          ell(c, x, 108, 27, 15, ['#f4c1d1', '#fff6ee', '#f7e3a1'][i]!); ell(c, x, 100, 17, 10, ['#f4c1d1', '#fff6ee', '#f7e3a1'][i]!);
          candle(x, 72, 22, ['#3e63dd', '#ff5d6c', '#ffb224'][i]!);
        }
      }
      break;
    }
    case 'grandma': case 'dad': case 'mom': case 'kid': {
      const who = KINDS[kind] as 'grandma' | 'dad' | 'mom' | 'kid';
      const bg = { grandma: ['#f6b7a0', '#9fd8cf', '#cdb4f0', '#f7d38a'], dad: ['#7fb0d8', '#97c78f', '#e0a96d', '#8d99c9'], mom: ['#f2c1d8', '#b7e3c2', '#ffd59e', '#a9c8f5'], kid: ['#ffd166', '#8ed0ff', '#c3f28a', '#ffaaa5'] }[who];
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 240, 176, [[0, pick(bg)], [1, '#4b4468']]));
      for (let i = 0; i < 7; i++) circ(c, hash(i, seed, 1) * 240, hash(i, seed, 2) * 110, 8 + 16 * hash(i, seed, 3), 'rgba(255,255,255,0.12)');
      const spec = {
        grandma: { skin: '#e9b693', hair: '#d9d6de', top: pick(['#7b4bb0', '#2f7d6b', '#b0433a', '#3f5ea8']) },
        dad: { skin: '#c98a64', hair: '#3b2a20', top: pick(['#2f5d8a', '#5b6e3a', '#8a4a2f', '#3a3f58']) },
        mom: { skin: '#f0c4a0', hair: '#5a2e1a', top: pick(['#d9486a', '#2e8b88', '#f0a23a', '#5c6ac4']) },
        kid: { skin: '#f3c6a5', hair: '#7a4a22', top: pick(['#3e63dd', '#2eb67d', '#ff6b4a', '#9b59b6']) },
      }[who];
      person(c, pick([120, 104, 138, 120]), 178, pick([1.18, 1.1, 1.14, 1.22]) * (who === 'kid' ? 0.95 : 1), { ...spec, kind: who, smile: v % 2 });
      break;
    }
    case 'beach': {
      rect(c, 0, 0, 240, 100, grad(c, 0, 0, 0, 100, [[0, pick(['#4aa8ff', '#ff9e6d', '#69c3ff', '#8a7dff'])], [1, '#d8f2ff']]));
      circ(c, pick([190, 60, 170, 80]), 36, 20, '#fff1b0');
      rect(c, 0, 92, 240, 40, grad(c, 0, 92, 0, 132, [[0, '#1b7fb5'], [1, '#54c3d8']]));
      for (let i = 0; i < 6; i++) rect(c, hash(i, seed) * 200, 100 + i * 5, 30, 1.6, 'rgba(255,255,255,0.7)');
      rect(c, 0, 128, 240, 48, '#f2d29b');
      const ux = pick([70, 160, 92, 176]);
      rect(c, ux - 2, 96, 4, 56, '#7a5a44');
      c.fillStyle = '#ff5d6c'; c.beginPath(); c.arc(ux, 100, 36, Math.PI, TAU); c.fill();
      c.fillStyle = '#f7f2e8'; c.beginPath(); c.moveTo(ux - 12, 100); c.arc(ux, 100, 36, Math.PI * 1.39, Math.PI * 1.61); c.lineTo(ux + 12, 100); c.fill();
      ell(c, ux + 44, 152, 14, 10, '#3e63dd');
      break;
    }
    case 'mountain': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 0, 130, [[0, pick(['#3f6fc2', '#ff8f70', '#2b3a67', '#6ec6ff'])], [1, '#ffe2c6']]));
      tri(c, [-20, 140, 70, 40, 160, 140], '#4f5d7e'); tri(c, [52, 60, 70, 40, 88, 60, 78, 56, 70, 66, 62, 56], '#f7fbff');
      tri(c, [60, 150, 160, 24, 262, 150], '#3c4866'); tri(c, [138, 52, 160, 24, 182, 52, 170, 47, 160, 60, 150, 47], '#f7fbff');
      ell(c, 120, 180, 190, 50, pick(['#34624a', '#dfe9f4', '#2f5140', '#4d7a4f']));
      for (let i = 0; i < 7; i++) pine(c, 20 + i * 34 + 8 * hash(i, seed), 168 - 8 * hash(i, seed, 2), 34 + 12 * hash(i, seed, 3), '#1f3f31');
      break;
    }
    case 'city': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 0, 176, [[0, pick(['#090f2e', '#1a0f33', '#04182a', '#231026'])], [1, pick(['#3b2a6b', '#713a6e', '#155264', '#7a3b4a'])]]));
      circ(c, pick([200, 36, 120, 180]), 30, 14, '#fff4cf');
      for (let b = 0; b < 9; b++) {
        const bx = b * 28 - 6, bh = 50 + 80 * hash(b, seed, 1);
        rect(c, bx, 176 - bh, 24, bh, '#141833');
        for (let wy = 176 - bh + 6; wy < 170; wy += 10) for (let wx = bx + 4; wx < bx + 20; wx += 7) if (hash(wx, wy, seed) > 0.55) rect(c, wx, wy, 3.5, 5, hash(wx, wy, 9) > 0.3 ? '#ffd77a' : '#7cd3ff');
      }
      break;
    }
    case 'food': {
      rect(c, 0, 0, 240, 176, pick(['#8a5a3b', '#2f4858', '#6b3a2a', '#44513a']));
      circ(c, 118, 92, 72, '#f2eee8'); circ(c, 118, 92, 58, '#e8e2da');
      if (v % 2 === 0) {
        for (let i = 0; i < 4; i++) ell(c, 118, 112 - i * 13, 46 - i * 2, 16, i % 2 ? '#e4a04a' : '#d98c36');
        ell(c, 118, 66, 26, 9, '#8a3d12'); rr(c, 108, 54, 20, 12, 4, '#fde28a'); circ(c, 140, 62, 7, '#e5484d'); circ(c, 96, 64, 7, '#e5484d');
      } else {
        circ(c, 118, 92, 50, '#e8b059'); circ(c, 118, 92, 43, '#d9452f'); circ(c, 118, 92, 40, '#f4cd6b');
        for (let i = 0; i < 9; i++) circ(c, 118 + 30 * Math.cos(i * 2.2) * hash(i, seed, 3), 92 + 30 * Math.sin(i * 2.2) * hash(i, seed, 4), 7, '#c8372b');
      }
      rr(c, 204, 40, 7, 100, 3, '#c9ced6'); rr(c, 22, 40, 7, 100, 3, '#c9ced6');
      break;
    }
    case 'fireworks': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 0, 176, [[0, '#070a1f'], [1, '#22154a']]));
      for (let b = 0; b < 3; b++) {
        const cx = 40 + 80 * b + 20 * hash(b, seed), cy = 40 + 34 * hash(b, seed, 2);
        const col = ['#ff5d6c', '#ffd166', '#7c9bff', '#5ee6a8'][(b + v) % 4]!;
        c.strokeStyle = col; c.lineWidth = 2.4; c.lineCap = 'round';
        for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, r0 = 10 + 6 * hash(i, b), r1 = 28 + 12 * hash(i, b, 4); c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke(); circ(c, cx + Math.cos(a) * (r1 + 5), cy + Math.sin(a) * (r1 + 5), 1.6, col); }
      }
      rect(c, 0, 150, 240, 26, '#0b0a14');
      for (let i = 0; i < 9; i++) { const px = 14 + i * 27; circ(c, px, 146, 8, '#0b0a14'); rr(c, px - 10, 150, 20, 26, 8, '#0b0a14'); }
      break;
    }
    case 'sunset': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 0, 140, [[0, pick(['#412e6e', '#20407a', '#5b2456', '#1f3b57'])], [0.55, pick(['#e8635a', '#ff8a4c', '#d9486a', '#f07b4f'])], [1, '#ffd27a']]));
      circ(c, pick([120, 76, 164, 130]), 108, 30, '#fff0b8');
      ell(c, 40, 186, 140, 52, '#2a1d3a'); ell(c, 210, 190, 130, 60, '#1c1230');
      const tx = pick([176, 40, 62, 200]);
      rect(c, tx - 3, 104, 6, 44, '#1c1230');
      for (let i = 0; i < 6; i++) circ(c, tx + (hash(i, seed, 1) - 0.5) * 40, 96 + (hash(i, seed, 2) - 0.5) * 24, 15, '#1c1230');
      break;
    }
    case 'cat': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 0, 176, [[0, pick(['#e9d5c4', '#cfd9ee', '#e3e8d0', '#f0d7e3'])], [1, '#b7a394']]));
      rr(c, -10, 104, 260, 90, 30, pick(['#c2553f', '#3f6e8c', '#7a9a4b', '#8a5aa5']));
      const coat = pick(['#f2a24a', '#3b3940', '#d9d3cb', '#8c6b52']);
      ell(c, 128, 112, 56, 30, coat); ell(c, 178, 128, 30, 9, coat, -0.5);
      circ(c, 88, 90, 30, coat);
      tri(c, [62, 76, 64, 44, 84, 64], coat); tri(c, [92, 62, 112, 44, 114, 78], coat);
      ell(c, 77, 88, 5, 7, '#2a1e16'); ell(c, 100, 88, 5, 7, '#2a1e16'); circ(c, 78.6, 85.5, 1.7, '#fff'); circ(c, 101.6, 85.5, 1.7, '#fff');
      tri(c, [84, 98, 92, 98, 88, 102], '#ff8da1');
      c.strokeStyle = 'rgba(40,30,30,0.6)'; c.lineWidth = 1.4;
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(88 + s * 9, 101 + i * 2); c.lineTo(88 + s * 38, 96 + i * 7); c.stroke(); }
      break;
    }
    case 'sign': {
      rect(c, 0, 0, 240, 176, grad(c, 0, 0, 0, 176, [[0, '#0f1b3a'], [1, '#2b2250']]));
      c.strokeStyle = '#3a2a1e'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 14); c.quadraticCurveTo(120, 40, 240, 10); c.stroke();
      for (let i = 0; i < 11; i++) { const px = 10 + i * 22, py = 17 + 22 * Math.sin((px / 240) * Math.PI); circ(c, px, py + 5, 4.5, ['#ffd166', '#ff5d6c', '#5ee6a8', '#7c9bff'][i % 4]!); circ(c, px, py + 5, 11, 'rgba(255,220,140,0.18)'); }
      rect(c, 58, 120, 8, 56, '#5d3b22'); rect(c, 174, 120, 8, 56, '#5d3b22');
      rr(c, 30, 52, 180, 76, 10, '#7b4a2b'); rr(c, 37, 59, 166, 62, 7, '#8f5a35');
      c.fillStyle = '#fff3df'; c.textAlign = 'center'; c.font = font(F.archivo(100, 900), 30); c.fillText(pick(['HOT COCOA', 'HOT COCOA', 'WARM CIDER', 'COOKIES']), 120, 92);
      c.font = font(F.archivo(100, 700), 17); c.fillStyle = '#ffd9a0'; c.fillText(pick(['STALL 7', 'OPEN TONIGHT', 'STALL 3', 'FRESH']), 120, 112);
      c.textAlign = 'left';
      snowfall(c, 24, seed);
      break;
    }
  }
  // a soft photographic finish: vignette
  const vg = c.createRadialGradient(120, 80, 60, 120, 90, 170);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.28)');
  rect(c, 0, 0, 240, 176, vg);
  c.restore();
}

/** A photo print: white border around the scene, centred at (cx, cy), width w (4:3). */
export function print(c: C, kind: number, v: number, cx: number, cy: number, w: number, o: { border?: number; shadow?: number; r?: number } = {}) {
  const h = (w * 3) / 4, b = o.border ?? Math.max(3, w * 0.032), r = o.r ?? w * 0.035;
  c.save();
  if (o.shadow !== 0) {
    const s = o.shadow ?? 1;
    for (const [dy, g, a] of [[w * 0.05, w * 0.05, 0.16], [w * 0.025, w * 0.015, 0.22]] as const) {
      c.fillStyle = `rgba(0,0,0,${a * clamp(s)})`; c.beginPath(); c.roundRect(cx - w / 2 - g / 2, cy - h / 2 + dy - g / 2, w + g, h + g, r + g / 2); c.fill();
    }
  }
  c.fillStyle = '#f7f2e8'; c.beginPath(); c.roundRect(cx - w / 2, cy - h / 2, w, h, r); c.fill();
  drawScene(c, kind, v, cx - w / 2 + b, cy - h / 2 + b, w - 2 * b, h - 2 * b);
  c.restore();
}

/** The atlas canvas: tile (kind * 4 + variant) in an 8 x 8 grid, each with its white border baked in. */
export function makeAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = ATLAS_COLS * TILE_W; cv.height = ATLAS_ROWS * TILE_H;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  for (let k = 0; k < KINDS.length; k++) for (let v = 0; v < 4; v++) {
    const i = k * 4 + v, x = (i % ATLAS_COLS) * TILE_W, y = Math.floor(i / ATLAS_COLS) * TILE_H;
    c.fillStyle = '#f7f2e8'; c.fillRect(x, y, TILE_W, TILE_H);
    drawScene(c, k, v, x + BORDER, y + BORDER, TILE_W - 2 * BORDER, TILE_H - 2 * BORDER);
  }
  return cv;
}
