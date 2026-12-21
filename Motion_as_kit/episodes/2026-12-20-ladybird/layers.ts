// layers.ts: the page pipeline of Documentation/LibWebFromLoadingToPainting.md as an exploded stack of five sheets that float above a renderer:
// HTML -> DOM, STYLE (selector matching + the cascade), LAYOUT (the layout tree, formatting contexts), LAYERS (stacking contexts: z-order), PIXELS (painted back to front).
// ILLUSTRATION: the page is invented (a tiny "Hello" page); the stages and their order are the docs'.
import * as THREE from 'three';
import { TAU } from '@engine/util';

export const SHEET_W = 5.6, SHEET_H = 3.5;
/** the sheets lean toward the camera so every one can be read */
export const TILT = 0.55;
export const STAGES: { key: string; name: string; sub: string; hex: string }[] = [
  { key: 'html', name: 'PARSE', sub: 'HTML into a DOM tree', hex: '#7FD4FF' },
  { key: 'style', name: 'STYLE', sub: 'selectors and the cascade', hex: '#FFB347' },
  { key: 'layout', name: 'LAYOUT', sub: 'a tree of boxes', hex: '#8CFFB4' },
  { key: 'stack', name: 'STACK', sub: 'layers in z-order', hex: '#FF6FD8' },
  { key: 'paint', name: 'PAINT', sub: 'back to front', hex: '#EAF0FF' },
];
const MONO = '"Plex-500", monospace', MONOB = '"Plex-600", monospace', DISP = '"Archivo-1000-900", sans-serif';

function sheet(hex: string, idx: number, title: string) {
  const cv = document.createElement('canvas'); cv.width = 1100; cv.height = 688;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#0A1022'; c.fillRect(0, 0, 1100, 688);
  const g = c.createLinearGradient(0, 0, 0, 688); g.addColorStop(0, 'rgba(60,90,200,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 1100, 688);
  c.strokeStyle = hex; c.lineWidth = 6; c.strokeRect(5, 5, 1090, 678);
  c.fillStyle = hex; c.fillRect(5, 5, 1090, 74);
  c.fillStyle = '#060A14'; c.font = `40px ${MONOB}`; c.textBaseline = 'middle'; c.fillText(`0${idx + 1}`, 32, 42); c.font = `40px ${DISP}`; c.fillText(title, 110, 44);
  return { cv, c };
}
function tex(cv: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; return t;
}
const rrect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

function drawParse() {
  const { cv, c } = sheet(STAGES[0]!.hex, 0, 'HTML  TO  DOM');
  c.font = `34px ${MONO}`; c.textBaseline = 'alphabetic';
  const rows: [number, string, string][] = [[0, '<html>', '#7FD4FF'], [1, '<body>', '#7FD4FF'], [2, '<h1>Hello</h1>', '#FFB347'], [2, '<img src="sky">', '#8CFFB4'], [2, '<p>A page.</p>', '#EAF0FF'], [2, '<button>Go</button>', '#FF6FD8'], [1, '</body>', '#7FD4FF'], [0, '</html>', '#7FD4FF']];
  rows.forEach(([ind, s, col], i) => { c.fillStyle = col; c.fillText(s, 46 + ind * 28, 150 + i * 60); });
  // the DOM tree on the right
  const nodes: [number, number, string, number][] = [[800, 170, 'html', -1], [800, 270, 'body', 0], [650, 390, 'h1', 1], [760, 390, 'img', 1], [870, 390, 'p', 1], [980, 390, 'button', 1]];
  c.lineWidth = 4; c.strokeStyle = '#3A508F';
  for (const [x, y, , p] of nodes) if (p >= 0) { const q = nodes[p]!; c.beginPath(); c.moveTo(q[0], q[1] + 24); c.lineTo(x, y - 24); c.stroke(); }
  for (const [x, y, name] of nodes) {
    const w = 26 + name.length * 22; rrect(c, x - w / 2, y - 26, w, 52, 26); c.fillStyle = '#16213F'; c.fill(); c.strokeStyle = '#7FD4FF'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#EAF0FF'; c.font = `28px ${MONO}`; c.textAlign = 'center'; c.fillText(name, x, y + 10); c.textAlign = 'left';
  }
  c.fillStyle = '#7A88B0'; c.font = `26px ${MONO}`; c.fillText('the DOM tree', 700, 530);
  return tex(cv);
}
function drawStyle() {
  const { cv, c } = sheet(STAGES[1]!.hex, 1, 'STYLE');
  c.textBaseline = 'alphabetic';
  const rows: [string, string, string][] = [['h1', 'color', '#EAF0FF'], ['h1', 'font-size', '32px'], ['p', 'color', '#9FB0D8'], ['button', 'background', '#FF6FD8'], ['img', 'width', '100%']];
  c.font = `32px ${MONO}`;
  rows.forEach(([sel, prop, val], i) => {
    const y = 150 + i * 78;
    rrect(c, 40, y - 40, 150, 56, 12); c.fillStyle = '#243459'; c.fill(); c.fillStyle = '#FFB347'; c.fillText(sel, 58, y);
    c.fillStyle = '#9FB0D8'; c.fillText(prop, 220, y); c.fillStyle = '#EAF0FF';
    if (val.startsWith('#')) { c.fillStyle = val; rrect(c, 470, y - 34, 46, 46, 10); c.fill(); c.fillStyle = '#EAF0FF'; c.fillText(val, 540, y); } else c.fillText(val, 470, y);
  });
  // the cascade: two origins, user-agent first, then author
  c.fillStyle = '#7A88B0'; c.font = `26px ${MONO}`; c.fillText('cascade:', 760, 160);
  const steps: [string, string][] = [['user-agent', '#3A508F'], ['author', '#FFB347']];
  steps.forEach(([s, col], i) => { rrect(c, 740, 190 + i * 110, 300, 80, 14); c.fillStyle = col; c.globalAlpha = 0.28; c.fill(); c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = 3; c.stroke(); c.fillStyle = '#EAF0FF'; c.font = `32px ${MONO}`; c.fillText(s, 770, 242 + i * 110); });
  c.strokeStyle = '#FFB347'; c.lineWidth = 5; c.beginPath(); c.moveTo(890, 270); c.lineTo(890, 296); c.moveTo(878, 286); c.lineTo(890, 298); c.lineTo(902, 286); c.stroke();
  return tex(cv);
}
function drawLayout() {
  const { cv, c } = sheet(STAGES[2]!.hex, 2, 'LAYOUT');
  c.lineWidth = 4;
  const boxes: [number, number, number, number, string, string][] = [[60, 120, 980, 520, '#8CFFB4', 'initial containing block'], [90, 150, 920, 90, '#FFB347', 'h1'], [90, 262, 540, 180, '#7FD4FF', 'img'], [660, 262, 350, 70, '#EAF0FF', 'p'], [660, 360, 190, 80, '#FF6FD8', 'button']];
  boxes.forEach(([x, y, w, h, col, nm], i) => {
    c.strokeStyle = col; c.setLineDash(i === 0 ? [14, 10] : []); c.strokeRect(x, y, w, h); c.setLineDash([]);
    c.fillStyle = col; c.globalAlpha = 0.1; c.fillRect(x, y, w, h); c.globalAlpha = 1;
    c.font = `24px ${MONO}`; c.fillStyle = col; c.fillText(nm, x + 12, y + 30);
  });
  // dimension lines
  c.strokeStyle = '#7A88B0'; c.lineWidth = 2; c.beginPath(); c.moveTo(90, 580); c.lineTo(1010, 580); c.moveTo(90, 568); c.lineTo(90, 592); c.moveTo(1010, 568); c.lineTo(1010, 592); c.stroke();
  c.fillStyle = '#9FB0D8'; c.font = `26px ${MONO}`; c.textAlign = 'center'; c.fillText('960 px', 550, 566); c.textAlign = 'left';
  return tex(cv);
}
function drawStack() {
  const { cv, c } = sheet(STAGES[3]!.hex, 3, 'STACKING CONTEXTS');
  const cards: [number, number, string, string][] = [[210, 410, '#3A508F', 'z 0  page'], [330, 320, '#FF6FD8', 'z 1  menu'], [450, 230, '#FFB347', 'z 2  popup']];
  cards.forEach(([x, y, col, nm]) => {
    c.save(); c.translate(x, y); c.transform(1, 0, -0.55, 1, 0, 0);
    rrect(c, 0, 0, 430, 200, 18); c.fillStyle = col; c.globalAlpha = 0.28; c.fill(); c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = 5; c.stroke();
    c.fillStyle = '#EAF0FF'; c.font = `34px ${MONOB}`; c.fillText(nm, 28, 120);
    c.restore();
  });
  c.strokeStyle = '#7A88B0'; c.lineWidth = 3; c.beginPath(); c.moveTo(900, 560); c.lineTo(900, 160); c.moveTo(886, 184); c.lineTo(900, 160); c.lineTo(914, 184); c.stroke();
  c.fillStyle = '#9FB0D8'; c.font = `30px ${MONO}`; c.fillText('z-index', 925, 400);
  return tex(cv);
}
function drawPaint() {
  const { cv, c } = sheet(STAGES[4]!.hex, 4, 'PAINT');
  // the finished page: what the compositor shows
  c.fillStyle = '#0E1530'; c.fillRect(30, 100, 1040, 560);
  c.fillStyle = '#EAF0FF'; c.fillRect(70, 150, 540, 60);
  c.fillStyle = '#9FB0D8'; c.fillRect(70, 250, 420, 24); c.fillRect(70, 290, 470, 24);
  const g = c.createLinearGradient(0, 320, 0, 600); g.addColorStop(0, '#2B3A7A'); g.addColorStop(0.6, '#FF9A5C'); g.addColorStop(1, '#FFD27A'); c.fillStyle = g; c.fillRect(70, 340, 540, 250);
  c.fillStyle = '#0E1530'; c.beginPath(); c.moveTo(70, 590); c.lineTo(70, 520); c.lineTo(190, 450); c.lineTo(300, 520); c.lineTo(420, 430); c.lineTo(540, 520); c.lineTo(610, 480); c.lineTo(610, 590); c.fill();
  c.fillStyle = '#FF6FD8'; rrect(c, 700, 150, 220, 72, 16); c.fill(); c.fillStyle = '#060A14'; c.font = `40px ${DISP}`; c.textAlign = 'center'; c.fillText('Go', 810, 200); c.textAlign = 'left';
  c.fillStyle = '#EAF0FF'; c.beginPath(); c.arc(910, 520, 52, 0, TAU); c.globalAlpha = 0.18; c.fill(); c.globalAlpha = 1;
  return tex(cv);
}

export class PageStack {
  group = new THREE.Group();
  sheets: THREE.Mesh[] = [];
  frames: THREE.LineSegments[] = [];
  mats: THREE.MeshBasicMaterial[] = [];
  aura: THREE.Mesh;
  auraMat: THREE.MeshBasicMaterial;
  constructor() {
    const makers = [drawParse, drawStyle, drawLayout, drawStack, drawPaint];
    makers.forEach((mk, i) => {
      const m = new THREE.MeshBasicMaterial({ map: mk(), transparent: true, side: THREE.DoubleSide, toneMapped: false, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SHEET_W, SHEET_H), m);
      mesh.rotation.x = -Math.PI / 2 + TILT; mesh.renderOrder = 7 + i; mesh.visible = false;
      const fm = new THREE.LineBasicMaterial({ color: new THREE.Color(STAGES[i]!.hex).multiplyScalar(1.8), transparent: true, opacity: 0 });
      const fr = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(SHEET_W, SHEET_H)), fm); fr.rotation.x = -Math.PI / 2 + TILT; fr.visible = false; fr.renderOrder = 7 + i;
      this.group.add(mesh, fr); this.sheets.push(mesh); this.frames.push(fr); this.mats.push(m);
    });
    // a soft aura behind the stack, so the sheets do not float in black
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d')!; const g = c.createRadialGradient(128, 128, 4, 128, 128, 128);
    g.addColorStop(0, 'rgba(90,150,255,0.5)'); g.addColorStop(0.5, 'rgba(50,80,200,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    const at = new THREE.CanvasTexture(cv); at.colorSpace = THREE.SRGBColorSpace;
    this.auraMat = new THREE.MeshBasicMaterial({ map: at, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
    this.aura = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), this.auraMat); this.aura.position.set(0, 7.6, -3.2); this.aura.renderOrder = 6; this.aura.visible = false;
    this.group.add(this.aura);
  }
  /** the group sits on the renderer's plot and is turned about the vertical; sheet i floats at height y (local) with opacity a (a = 0 hides it) */
  set(i: number, y: number, a: number) {
    const m = this.sheets[i]!, f = this.frames[i]!, mat = this.mats[i]!;
    m.visible = f.visible = a > 0.003;
    m.position.set(0, y, 0); f.position.set(0, y + 0.002, 0);
    mat.opacity = a; (f.material as THREE.LineBasicMaterial).opacity = Math.min(1, a * 1.1);
  }
  setAura(a: number) { this.auraMat.opacity = a; this.aura.visible = a > 0.003; }
  /** a world point beside the left edge of sheet i at local height y */
  leftEdge(y: number) { return this.group.localToWorld(new THREE.Vector3(-SHEET_W * 0.5 - 0.15, y + 0.2, 0.1)); }
}
