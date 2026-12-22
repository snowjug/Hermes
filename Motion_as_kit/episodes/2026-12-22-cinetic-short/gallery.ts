// The painting wall in 3D (three core only): plaster wall, a lamp pool, the gilded frame, the ink print (the Cinetic Jump
// example, recreated), its museum placard with the line of code, droplets and dust. main.ts computes a State per instant.
import * as THREE from 'three';
import { font } from '@engine/type';
import { clamp, hash, TAU } from '@engine/util';
import { paperCanvas } from '@ep/draw';
import { buildSplash, splashCanvas, InkMesh, Droplets, INKS, type InkName, type Splash } from '@ep/ink';
import {
  canvas, ctx2, texture, wallCanvas, poolCanvas, shadowCanvas, goldCanvas, frameGeometry, str, fit,
  CREAM, BONE, TXT, BRASS, BRASSD, GRAPH, COND, HEAD, MONOB, SERIFI, COBALT, RED, LAGOON, type C,
} from '@ep/look';

export const D = 960 / Math.tan((15 * Math.PI) / 180);
export const PAINT = { px: 482, py: 791, w: 700, h: 598 };
export const FRAME = { px: 482, py: 791, w: 820, h: 718 };
export const PLACARD = { px: 482, py: 1258, w: 660, h: 150 };

export interface Cam { tx: number; ty: number; zoom: number; yaw: number; pitch: number }
export type Head = 'hook' | 'cobalt' | 'coral' | 'lagoon' | 'ask' | 'none';
export interface State {
  t: number;
  cam: Cam;
  ink: { a: InkName; b: InkName; wave: number; prog: number };
  jump: { a: number; s: number; rot: number };
  ascii: [number, number];
  pool: { col: string; a: number };
  wash: { col: string; a: number };
  head: { key: Head; typed: number; p: number; a?: number };
  code: { value: string; col: string; sel: number; caret: boolean };
  hint: { a: number; caret: boolean };
  drops: { which: 0 | 1 | 2 | 3; age: number; a: number }[];
}

const wx = (px: number) => px - 540;
const wy = (py: number) => 960 - py;

/** place a plane so that at zoom 1 it covers the design rectangle (px, py centre, size w x h) at depth z */
function place(m: THREE.Object3D, px: number, py: number, z: number, w?: number, h?: number) {
  const k = (D - z) / D;
  m.position.set(wx(px) * k, wy(py) * k, z);
  if (w !== undefined) m.scale.set(w * k, h! * k, 1);
}

function plane(tex: THREE.Texture | null, o: { opacity?: number; add?: boolean; color?: string; transparent?: boolean } = {}, order = 0) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: o.transparent ?? true, opacity: o.opacity ?? 1, depthWrite: !(o.transparent ?? true), color: o.color ?? '#FFFFFF' });
  if (o.add) mat.blending = THREE.AdditiveBlending;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.renderOrder = order; m.frustumCulled = false;
  return m;
}

export class Gallery {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1080 / 1920, 10, 20000);
  splash!: Splash;
  private ink!: InkMesh;
  private drops: Droplets[] = [];
  private jump!: ReturnType<typeof plane>;
  private ascii!: ReturnType<typeof plane>;
  private asciiTex!: THREE.CanvasTexture;
  private pool!: ReturnType<typeof plane>;
  private wash!: ReturnType<typeof plane>;
  private headCv = canvas(1880, 640);
  private headTex!: THREE.CanvasTexture;
  private headMat!: THREE.MeshBasicMaterial;
  private headKey = '';
  private placCv = canvas(1320, 300);
  private placTex!: THREE.CanvasTexture;
  private placKey = '';
  private dust!: THREE.Points;
  private dustSeed: { x: number; y: number; z: number; r: number; p: number }[] = [];
  private glint!: ReturnType<typeof plane>;
  private hint!: ReturnType<typeof plane>;
  private hintCv = canvas(1120, 320);
  private hintTex!: THREE.CanvasTexture;
  private hintKey = '';
  private dur: number;

  constructor(dur: number) {
    this.dur = dur;
    const S = this.scene;
    // wall, lamp pool, colour wash
    const wall = plane(texture(wallCanvas(1300, 1700, 3, 64)), { transparent: false }, 0);
    place(wall, 540, 960, -60, 2600, 3400);
    this.pool = plane(texture(poolCanvas()), { add: true, opacity: 0.5 }, 1);
    place(this.pool, 482, 700, -52, 1560, 1900);
    this.wash = plane(null, { add: true, opacity: 0 }, 2);
    place(this.wash, 540, 960, -51, 2600, 3400);
    S.add(wall, this.pool, this.wash);
    // shadows on the wall
    const fs = shadowCanvas(FRAME.w / 2, FRAME.h / 2, 18);
    const fsh = plane(texture(fs.cv), { opacity: 0.62 }, 3);
    place(fsh, FRAME.px + 8, FRAME.py + 40, -55, fs.cv.width * 2, fs.cv.height * 2);
    const ps = shadowCanvas(PLACARD.w / 2, PLACARD.h / 2, 8);
    const psh = plane(texture(ps.cv), { opacity: 0.55 }, 3);
    place(psh, PLACARD.px + 4, PLACARD.py + 18, -55, ps.cv.width * 2, ps.cv.height * 2);
    S.add(fsh, psh);
    // wall lettering
    this.headTex = texture(this.headCv);
    const head = plane(this.headTex, {}, 4);
    this.headMat = head.material as THREE.MeshBasicMaterial;
    place(head, 482, 312, -50, 940, 320);
    S.add(head);
    // the gilded frame
    const gold = texture(goldCanvas(), true);
    const geo = frameGeometry(FRAME.w, FRAME.h, [[0, 0], [3, 30], [16, 46], [34, 42], [38, 25], [46, 31], [54, 35], [60, 13]]);
    const frame = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: gold, vertexColors: true }));
    frame.position.set(wx(FRAME.px), wy(FRAME.py), 0);
    frame.renderOrder = 5;
    S.add(frame);
    // the print
    const paper = plane(texture(paperCanvas(PAINT.w + 8, PAINT.h + 8, CREAM)), { transparent: false }, 6);
    place(paper, PAINT.px, PAINT.py, 12, PAINT.w + 8, PAINT.h + 8);
    S.add(paper);
    this.splash = buildSplash({ w: PAINT.w, h: PAINT.h, seed: 21, rx: 186, ry: 160, fingers: 34, drops: 130, specks: 300 });
    this.ink = new InkMesh(this.splash, 'cobalt', 'coral');
    this.ink.mesh.material.depthTest = true;
    this.ink.mesh.renderOrder = 7;
    place(this.ink.mesh, PAINT.px, PAINT.py, 13);
    this.ink.mesh.scale.setScalar((D - 13) / D);
    S.add(this.ink.mesh);
    // the painting seen as code
    this.asciiTex = texture(this.asciiCanvas());
    this.ascii = plane(this.asciiTex, {}, 8);
    place(this.ascii, PAINT.px, PAINT.py, 14, PAINT.w, PAINT.h);
    S.add(this.ascii);
    // the word of the demo
    const jc = canvas(640, 300), j = ctx2(jc);
    j.font = font(HEAD, 208); j.textAlign = 'center'; j.textBaseline = 'middle';
    j.fillStyle = 'rgba(6,8,30,0.35)'; j.fillText('jump', 326, 150);
    j.fillStyle = '#FFFFFF'; j.fillText('jump', 320, 142);
    this.jump = plane(texture(jc), {}, 9);
    place(this.jump, PAINT.px, PAINT.py, 17, 560, 262);
    S.add(this.jump);
    // the empty canvas waits for the viewer's film (the question at the end)
    this.hintTex = texture(this.hintCv);
    this.hint = plane(this.hintTex, {}, 9);
    place(this.hint, PAINT.px, PAINT.py, 15, 560, 160);
    S.add(this.hint);
    // a glint that travels along the gilding
    this.glint = plane(texture(poolCanvas(128)), { add: true, opacity: 0.5, color: '#FFE9B0' }, 10);
    S.add(this.glint);
    // the placard
    this.placTex = texture(this.placCv);
    const plac = plane(this.placTex, {}, 12);
    place(plac, PLACARD.px, PLACARD.py, 20, PLACARD.w, PLACARD.h);
    S.add(plac);
    // ink drops in the air: the splash, two repaints, the pink ones
    for (const [n, seed, spread] of [[90, 5, 0.42], [120, 17, 0.5], [120, 29, 0.5], [110, 43, 0.56]] as const) {
      const d = new Droplets(n, seed, spread);
      d.mesh.renderOrder = 13; d.mesh.position.set(0, 0, 30);
      this.drops.push(d); S.add(d.mesh);
    }
    this.drops[0]!.inks('cobalt'); this.drops[1]!.inks('coral'); this.drops[2]!.inks('lagoon'); this.drops[3]!.inks('lagoon');
    const pinks = INKS.lagoon.accent, c = new THREE.Color();
    for (let i = 0; i < 110; i++) this.drops[3]!.mesh.setColorAt(i, c.set(i % 5 === 0 ? INKS.lagoon.main[2] : pinks[1 + (i % 2)]!));
    this.drops[3]!.mesh.instanceColor!.needsUpdate = true;
    // dust in the lamp light
    const dot = canvas(32, 32), dc = ctx2(dot);
    const gr = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,235,200,1)'); gr.addColorStop(0.35, 'rgba(255,225,180,0.6)'); gr.addColorStop(1, 'rgba(255,220,170,0)');
    dc.fillStyle = gr; dc.fillRect(0, 0, 32, 32);
    const pos = new Float32Array(160 * 3);
    for (let i = 0; i < 160; i++) this.dustSeed.push({ x: (hash(i, 61) - 0.5) * 1100, y: (hash(i, 62) - 0.5) * 2000, z: hash(i, 63) * 500, r: 10 + 40 * hash(i, 64), p: hash(i, 65) * TAU });
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: texture(dot), size: 7, sizeAttenuation: false, transparent: true, depthWrite: false, opacity: 0.55, blending: THREE.AdditiveBlending }));
    this.dust.renderOrder = 14; this.dust.frustumCulled = false;
    S.add(this.dust);
  }

  /** the print redrawn in characters: the painting is code */
  private asciiCanvas() {
    const src = splashCanvas(this.splash, 'cobalt', PAINT.w);
    const s = ctx2(src).getImageData(0, 0, src.width, src.height).data;
    const word = canvas(PAINT.w, PAINT.h), w = ctx2(word);
    w.font = font(HEAD, 208); w.textAlign = 'center'; w.textBaseline = 'middle'; w.fillStyle = '#fff'; w.fillText('jump', PAINT.w / 2, PAINT.h / 2 - 2);
    const wd = w.getImageData(0, 0, word.width, word.height).data;
    const cv = canvas(PAINT.w, PAINT.h), c = ctx2(cv);
    c.fillStyle = '#0B0E26'; c.fillRect(0, 0, PAINT.w, PAINT.h);
    const text = 'ink="Cobalt";def frame(at,palette):spring.draw(surface.getCanvas(),at,palette);';
    let n = 0;
    c.font = font(MONOB, 30); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let y = 17; y < PAINT.h; y += 30) {
      for (let x = 12; x < PAINT.w; x += 20) {
        const p = (Math.round(y) * PAINT.w + Math.round(x)) * 4;
        const a = s[p + 3]!, onWord = wd[p + 3]! > 120;
        const ch = text[n++ % text.length]!;
        if (onWord) { c.fillStyle = '#FFFFFF'; c.fillText(ch, x, y); continue; }
        if (a > 110) {
          const r = Math.min(255, s[p]! + 60), g = Math.min(255, s[p + 1]! + 70), b = Math.min(255, s[p + 2]! + 70);
          c.fillStyle = `rgb(${r},${g},${b})`; c.fillText(ch, x, y);
        } else if (hash(x, y, 9) < 0.34) { c.fillStyle = 'rgba(140,150,210,0.30)'; c.fillText(ch, x, y); }
      }
    }
    return cv;
  }

  private drawHead(h: State['head']) {
    const key = `${h.key}|${h.typed}|${Math.round(h.p * 60)}`;
    if (key === this.headKey) return;
    this.headKey = key;
    const c = ctx2(this.headCv);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.headCv.width, this.headCv.height);
    c.setTransform(2, 0, 0, 2, 0, 0);
    const cx = 470;
    const big = (s: string, y: number, size: number, col: string, p = 1) => {
      // letters drop in one by one
      const chars = [...s];
      c.font = font(COND, size); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      const widths = chars.map((ch) => c.measureText(ch).width + size * 0.012);
      let x = cx - widths.reduce((a, b) => a + b, 0) / 2;
      chars.forEach((ch, i) => {
        const u = clamp((p * (chars.length + 5) - i) / 5);
        if (u > 0) {
          const back = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2);
          c.globalAlpha = clamp(u * 2);
          c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillText(ch, x + 5, y + 7 - (1 - back) * 60);
          c.fillStyle = col; c.fillText(ch, x, y - (1 - back) * 60);
          c.globalAlpha = 1;
        }
        x += widths[i]!;
      });
    };
    if (h.key === 'hook') {
      const size = fit('THIS PAINTING', COND, 132, 800);
      big('THIS PAINTING', 134, size, BONE);
      // the second line sits on a cobalt band; its letters are pre-lettered faint, then typed bright
      const line = 'IS CODE.';
      c.font = font(COND, size);
      const w = c.measureText(line).width;
      const x0 = cx - w / 2;
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(x0 - 24, 162, w + 56, 124);
      c.fillStyle = COBALT; c.fillRect(x0 - 30, 154, w + 60, 124);
      c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.fillStyle = '#FFFFFF'; c.fillText(line, x0, 260);
    } else if (h.key === 'cobalt' || h.key === 'coral' || h.key === 'lagoon') {
      const name = h.key === 'cobalt' ? 'COBALT' : h.key === 'coral' ? 'CORAL' : 'LAGOON';
      const col = h.key === 'cobalt' ? '#5C86FF' : h.key === 'coral' ? '#FF6A55' : '#2FD3B3';
      big(name, 248, fit(name, COND, 232, 800), col, h.p);
    } else if (h.key === 'ask') {
      const size = fit('WHAT WOULD YOU', COND, 126, 800);
      big('WHAT WOULD YOU', 128, size, BONE, h.p * 1.3);
      big('MAKE FIRST?', 270, fit('MAKE FIRST?', COND, 168, 800), BRASS, clamp(h.p * 1.6 - 0.6));
    }
    this.headTex.needsUpdate = true;
  }

  private drawPlacard(code: State['code']) {
    const key = `${code.value}|${code.col}|${Math.round(code.sel * 30)}|${code.caret}`;
    if (key === this.placKey) return;
    this.placKey = key;
    const c = ctx2(this.placCv) as C;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 1320, 300);
    c.setTransform(2, 0, 0, 2, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, 150);
    g.addColorStop(0, '#FBF6EA'); g.addColorStop(1, '#E6DCC6');
    c.fillStyle = g; c.beginPath(); c.roundRect(2, 2, 656, 146, 10); c.fill();
    c.strokeStyle = BRASSD; c.lineWidth = 3; c.beginPath(); c.roundRect(9, 9, 642, 132, 6); c.stroke();
    for (const x of [24, 636]) {
      const pg = c.createRadialGradient(x - 2, 22, 1, x, 24, 9);
      pg.addColorStop(0, '#FFF0B8'); pg.addColorStop(1, '#7E5C1E');
      c.fillStyle = pg; c.beginPath(); c.arc(x, 24, 7.5, 0, TAU); c.fill();
    }
    // "JUMP, A CINETIC EXAMPLE": the name stands out (it is the only place the tool is named in the first seconds)
    const parts: [string, string, number, string][] = [['JUMP, A ', SERIFI, 36, GRAPH], ['CINETIC', HEAD, 38, TXT], [' EXAMPLE', SERIFI, 36, GRAPH]];
    const widths = parts.map(([s, fam, sz]) => { c.font = font(fam, sz); return c.measureText(s).width; });
    let hx = 330 - widths.reduce((a, b) => a + b, 0) / 2;
    parts.forEach(([s, fam, sz, col], i) => { str(c, s, hx, 52, sz, fam, col); hx += widths[i]!; });
    c.fillStyle = 'rgba(74,63,87,0.25)'; c.fillRect(60, 66, 540, 2);
    const size = 64;
    c.font = font(MONOB, size);
    const tok: [string, string][] = [['ink', TXT], [' = ', '#7A6E8C'], ['"', code.col], [code.value, code.col], ['"', code.col]];
    // centred on the widest value, so "ink =" never shifts while the word is retyped
    const total = c.measureText('ink = "Lagoon"').width;
    let x = 330 - total / 2;
    const y = 126;
    for (let i = 0; i < tok.length; i++) {
      const [s, col] = tok[i]!;
      if (i === 3 && code.sel > 0 && s) { c.fillStyle = 'rgba(21,70,216,0.26)'; c.fillRect(x - 2, y - 56, c.measureText(s).width * code.sel + 4, 70); }
      c.fillStyle = col; c.fillText(s, x, y);
      x += c.measureText(s).width;
      if (i === 3 && code.caret) { c.fillStyle = TXT; c.fillRect(x + 1, y - 52, 6, 62); }
      if (i === 3 && !s) x += c.measureText(' ').width;
    }
    this.placTex.needsUpdate = true;
  }

  private drawHint(h: State['hint']) {
    this.hint.visible = h.a > 0.001;
    if (!this.hint.visible) return;
    const key = `${h.a.toFixed(2)}|${h.caret}`;
    if (key === this.hintKey) return;
    this.hintKey = key;
    const c = ctx2(this.hintCv);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 1120, 320); c.setTransform(2, 0, 0, 2, 0, 0);
    c.globalAlpha = h.a;
    str(c, 'your film here', 280, 100, 76, SERIFI, '#3A2F52', { align: 'center' });
    if (h.caret) { c.fillStyle = COBALT; c.fillRect(528, 40, 10, 76); }
    c.globalAlpha = 1;
    this.hintTex.needsUpdate = true;
  }

  /** camera: zoom 1, yaw 0 maps the wall plane 1:1 onto the design px */
  private aim(cam: Cam) {
    const dist = D / cam.zoom;
    const cy = Math.cos(cam.pitch);
    this.camera.position.set(cam.tx + dist * Math.sin(cam.yaw) * cy, cam.ty + dist * Math.sin(cam.pitch), dist * Math.cos(cam.yaw) * cy);
    this.camera.lookAt(cam.tx, cam.ty, 0);
    this.camera.updateMatrixWorld();
  }

  update(s: State) {
    this.aim(s.cam);
    this.drawHead(s.head);
    this.headMat.opacity = s.head.a ?? 1;
    this.drawPlacard(s.code);
    this.drawHint(s.hint);
    this.ink.inks(s.ink.a, s.ink.b);
    this.ink.set(s.ink.prog, s.ink.wave);
    const jm = this.jump.material as THREE.MeshBasicMaterial;
    jm.opacity = s.jump.a; this.jump.visible = s.jump.a > 0.001;
    const k = (D - 17) / D;
    this.jump.scale.set(560 * k * s.jump.s, 262 * k * (2 - s.jump.s), 1);
    this.jump.rotation.z = s.jump.rot;
    // the code view: the band [a, b] of the print, from its top
    const [a, b] = s.ascii;
    this.ascii.visible = b - a > 0.002;
    if (this.ascii.visible) {
      const kk = (D - 14) / D;
      this.ascii.scale.set(PAINT.w * kk, PAINT.h * (b - a) * kk, 1);
      this.ascii.position.y = (wy(PAINT.py) + PAINT.h / 2 - (PAINT.h * (a + b)) / 2) * kk;
      this.asciiTex.repeat.set(1, b - a); this.asciiTex.offset.set(0, 1 - b);
    }
    const pm = this.pool.material as THREE.MeshBasicMaterial;
    pm.color.set(s.pool.col); pm.opacity = s.pool.a;
    const wm = this.wash.material as THREE.MeshBasicMaterial;
    wm.color.set(s.wash.col); wm.opacity = s.wash.a; this.wash.visible = s.wash.a > 0.002;
    for (let i = 0; i < 4; i++) this.drops[i]!.set(-1);
    for (const d of s.drops) this.drops[d.which]!.set(d.age, d.a, wx(PAINT.px), wy(PAINT.py));
    // glint: one slow pass a loop along the top and left mouldings (periodic in the piece's length)
    const u = ((s.t / this.dur) * 4) % 1;
    const gx = FRAME.px - FRAME.w / 2 + 18 + (FRAME.w - 36) * u, gy = FRAME.py - FRAME.h / 2 + 18;
    place(this.glint, gx, gy, 48, 150, 34);
    (this.glint.material as THREE.MeshBasicMaterial).opacity = 0.75 * Math.sin(Math.PI * u) ** 2;
    const arr = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    const ph = (TAU * s.t) / this.dur;
    this.dustSeed.forEach((d, i) => {
      arr.setXYZ(i, d.x + d.r * Math.sin(ph * 3 + d.p) - 60, d.y + d.r * 1.6 * Math.cos(ph * 2 + d.p * 1.7), d.z);
    });
    arr.needsUpdate = true;
  }
}

export const INKTXT: Record<InkName, string> = { cobalt: COBALT, coral: RED, lagoon: LAGOON };
