// The 3D actors: a matte graphite remote (the Home button is orange) and the screen panel above it, either a TV or a card, which
// turns on its vertical axis to show a new side. World units are screen pixels at z = 0, so the TV's texture maps 1:1.
import * as THREE from 'three';
import { CW, CH, SW, SH } from './screens';

export const FOV = 30;
export const CAMD = 960 / Math.tan(((FOV / 2) * Math.PI) / 180);
export const TVX = 470, TVY = 690, CARDY = 716;
/** the remote pivots around its Home button */
export const HOME: [number, number] = [470, 1140];
/** the remote is shrunk around Home so its D-pad clears the captions */
export const REMOTE_S = 0.86;
const TILT = -0.4;
const W = (x: number) => x - 540, H = (y: number) => 960 - y;

/** local (x, y) on the remote's face plane that projects to screen (sx, sy) at rest */
function onFace(sx: number, sy: number): [number, number] {
  const c = Math.cos(TILT), s = Math.sin(TILT), k = 960 - sy, y0 = H(HOME[1]);
  const ly = (CAMD * (k - y0)) / (c * CAMD + k * s);
  const z = ly * s;
  return [((sx - 540) * (CAMD - z)) / CAMD - W(HOME[0]), ly];
}

function rrShape(w: number, h: number, r: number, y0 = -h / 2) {
  const s = new THREE.Shape(), x = -w / 2, y = y0;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
/** a rounded slab whose front face sits at z = 0 */
function slab(w: number, h: number, r: number, depth: number, bevel: number, mat: THREE.Material, y0?: number) {
  const g = new THREE.ExtrudeGeometry(rrShape(w - 2 * bevel, h - 2 * bevel, Math.max(4, r - bevel), y0 === undefined ? undefined : y0 + bevel), {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 8, curveSegments: 32 });
  g.translate(0, 0, -(depth + bevel));
  return new THREE.Mesh(g, mat);
}
const std = (color: string, roughness = 0.55, metalness = 0.05) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function canvasTex(w: number, h: number, draw?: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  draw?.(ctx);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  return { cv, ctx, tex };
}
/** a soft blurred rounded rect, used as a drop shadow */
function shadowPlane(w: number, h: number, r: number, blur: number, opacity: number) {
  const pad = blur * 3, t = canvasTex(Math.round((w + 2 * pad) / 4), Math.round((h + 2 * pad) / 4), (c) => {
    c.scale(0.25, 0.25);
    c.filter = `blur(${blur / 4}px)`;
    c.fillStyle = '#000'; c.beginPath(); c.roundRect(pad, pad, w, h, r); c.fill();
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * pad, h + 2 * pad), new THREE.MeshBasicMaterial({ map: t.tex, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  return m;
}

/** a domed push button of radius r standing h above the face */
function button(r: number, h: number, mat: THREE.Material) {
  const pts = [[0, h * 0.84], [r * 0.5, h * 0.87], [r * 0.8, h * 1.0], [r * 0.93, h * 0.92], [r, h * 0.66], [r, -6]].map(([x, y]) => new THREE.Vector2(x!, y!));
  const g = new THREE.LatheGeometry(pts.reverse(), 64);
  g.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
function glyph(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, z: number) {
  const t = canvasTex(256, 256, (c) => { c.translate(128, 128); draw(c, 100); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: t.tex, transparent: true, depthWrite: false, toneMapped: false }));
  m.position.z = z;
  return m;
}
const line = (c: CanvasRenderingContext2D, col: string, lw: number) => { c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; };

export interface Pose {
  /** panel turn (radians) and forward push (px) */
  turn: number; push: number;
  /** panel drift: screen-px offsets (+x right, +y down), scale, and a small float tilt (radians) */
  px: number; py: number; ps: number; rx: number; ry: number;
  form: 'tv' | 'card'; cardDark: boolean;
  /** remote: Home press 0..1, OK press 0..1, D-pad down 0..1, extra drop (px), sway angles, IR glow 0..1 */
  home: number; okp: number; dn: number; dropY: number; sway: number; yaw: number; ir: number;
}

export class Set3D {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1080 / 1920, 100, 20000);
  screen = canvasTex(SW, SH);
  card = canvasTex(CW, CH);
  private tv = new THREE.Group();
  private cardG = new THREE.Group();
  private cardBody!: THREE.Mesh;
  remote = new THREE.Group();
  private homeB = new THREE.Group();
  private okB = new THREE.Group();
  private dpad = new THREE.Group();
  private homeMat = new THREE.MeshStandardMaterial({ color: '#ff6a3d', roughness: 0.34, metalness: 0.0, emissive: new THREE.Color('#ff3300'), emissiveIntensity: 0.1 });
  private haloMat = new THREE.MeshBasicMaterial({ color: '#ff8a55', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  private irMat = new THREE.MeshStandardMaterial({ color: '#2a1210', roughness: 0.14, metalness: 0.55, emissive: new THREE.Color('#ff4a12'), emissiveIntensity: 0 });
  /** local positions on the remote face, for the 2D effects */
  pts: Record<'home' | 'ok' | 'dn' | 'ir', THREE.Vector3> = { home: new THREE.Vector3(), ok: new THREE.Vector3(), dn: new THREE.Vector3(), ir: new THREE.Vector3() };

  constructor() {
    this.camera.position.set(0, 0, CAMD);
    this.camera.lookAt(0, 0, 0);
    const hemi = new THREE.HemisphereLight(0xfff6ea, 0x3d3833, 1.35);
    const key = new THREE.DirectionalLight(0xfff4e8, 2.3); key.position.set(-900, 1100, 1400);
    const rim = new THREE.DirectionalLight(0xffc7a6, 2.0); rim.position.set(1200, 200, 260);
    const low = new THREE.DirectionalLight(0xcfdcff, 0.55); low.position.set(600, -900, 900);
    this.scene.add(hemi, key, rim, low);
    this.buildTV();
    this.buildCard();
    this.buildRemote();
    this.scene.add(this.tv, this.cardG, this.remote);
  }

  private buildTV() {
    const g = this.tv;
    g.position.set(W(TVX), H(TVY), 0);
    const bez = slab(SW + 24, SH + 24, 22, 26, 5, std('#16171b', 0.34, 0.35));
    bez.position.z = -0.5;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: this.screen.tex, toneMapped: false }));
    scr.position.z = 0.6;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(84, 26, 20), std('#202127', 0.3, 0.6));
    neck.position.set(0, -SH / 2 - 24, -20);
    const foot = slab(340, 16, 8, 60, 3, std('#1d1e24', 0.3, 0.6));
    foot.position.set(0, -SH / 2 - 42, 10);
    const sh = shadowPlane(SW + 24, SH + 24, 24, 34, 0.3);
    sh.position.set(8, -26, -70);
    // the foot's soft contact shadow, so the set stands on something
    const contact = shadowPlane(420, 14, 7, 20, 0.45);
    contact.position.set(10, -SH / 2 - 58, -24);
    g.add(sh, contact, bez, scr, neck, foot);
  }

  private buildCard() {
    const g = this.cardG;
    g.position.set(W(TVX), H(CARDY), 0);
    this.cardBody = slab(CW - 4, CH - 4, 42, 22, 4, std('#e9e5dd', 0.6, 0.0));
    this.cardBody.position.z = -0.8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), new THREE.MeshBasicMaterial({ map: this.card.tex, transparent: true, toneMapped: false }));
    face.position.z = 0.6;
    const sh = shadowPlane(CW, CH, 42, 34, 0.34);
    sh.position.set(8, -26, -70);
    g.add(sh, this.cardBody, face);
  }

  private buildRemote() {
    const r = this.remote;
    r.position.set(W(HOME[0]), H(HOME[1]), 0);
    r.rotation.x = TILT;
    r.scale.setScalar(REMOTE_S);
    // body: top edge near screen y 1008 (at REMOTE_S), running off the bottom of the frame
    const [, top] = onFace(470, 986);
    const body = slab(404, top + 1150, 138, 52, 24, std('#383841', 0.32, 0.18), -1150);
    body.position.z = 0;
    const sh = shadowPlane(404, top + 1150, 138, 46, 0.36);
    sh.position.set(34, -34 - (top + 1150) / 2 + top, -150);
    // a faint inner face, so the slab reads as two materials
    const face = new THREE.Mesh(new THREE.ShapeGeometry(rrShape(360, top + 1150 - 44, 118, -1150 + 22), 32), std('#30303a', 0.62, 0.1));
    face.position.z = 0.6;
    r.add(sh, body, face);

    const dark = () => std('#1f1f26', 0.42, 0.15);
    const at = (sx: number, sy: number, z = 0) => { const [x, y] = onFace(sx, sy); return new THREE.Vector3(x, y, z); };

    // IR lens at the top
    const ir = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), this.irMat);
    ir.scale.set(34, 11, 9);
    this.pts.ir.copy(at(470, 1014, 4));
    ir.position.copy(this.pts.ir);
    r.add(ir);

    // Home: the hero, on a soft collar that glows when pressed
    this.pts.home.copy(at(HOME[0], HOME[1], 26));
    const hp = at(HOME[0], HOME[1]);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(95, 9, 20, 72), std('#1b1b21', 0.5, 0.2));
    collar.position.copy(hp).setZ(2);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(95, 5, 12, 72), this.haloMat);
    halo.position.copy(hp).setZ(10);
    r.add(collar, halo);
    this.homeB.position.copy(hp);
    this.homeB.add(button(82, 30, this.homeMat));
    this.homeB.add(glyph(108, (c, s) => {
      line(c, '#ffffff', 15);
      c.beginPath(); c.moveTo(-s * 0.56, -s * 0.02); c.lineTo(0, -s * 0.52); c.lineTo(s * 0.56, -s * 0.02); c.stroke();
      c.beginPath(); c.moveTo(-s * 0.38, -s * 0.12); c.lineTo(-s * 0.38, s * 0.46); c.lineTo(s * 0.38, s * 0.46); c.lineTo(s * 0.38, -s * 0.12); c.stroke();
      c.fillRect(-s * 0.11, s * 0.1, s * 0.22, s * 0.36);
    }, 31));
    r.add(this.homeB);

    // Back and menu beside it
    const small = (sx: number, sy: number, rad: number, draw: (c: CanvasRenderingContext2D, s: number) => void) => {
      const g = new THREE.Group();
      g.position.copy(at(sx, sy));
      g.add(button(rad, 18, dark()), glyph(rad * 1.7, draw, 19));
      r.add(g);
    };
    small(322, 1140, 38, (c, s) => { line(c, '#e8e6e0', 14); c.beginPath(); c.moveTo(s * 0.18, -s * 0.34); c.lineTo(-s * 0.3, 0); c.lineTo(s * 0.18, s * 0.34); c.moveTo(-s * 0.3, 0); c.lineTo(s * 0.4, 0); c.stroke(); });
    small(618, 1140, 38, (c, s) => { line(c, '#e8e6e0', 14); for (const y of [-0.28, 0, 0.28]) { c.beginPath(); c.moveTo(-s * 0.34, s * y); c.lineTo(s * 0.34, s * y); c.stroke(); } });
    small(350, 1026, 23, (c, s) => { line(c, '#ff6a55', 22); c.beginPath(); c.arc(0, s * 0.06, s * 0.42, -Math.PI * 0.32, Math.PI * 1.32); c.stroke(); c.beginPath(); c.moveTo(0, -s * 0.55); c.lineTo(0, -s * 0.05); c.stroke(); });
    small(590, 1026, 23, (c, s) => { line(c, '#e8e6e0', 20); c.strokeRect(-s * 0.46, -s * 0.34, s * 0.92, s * 0.68); c.beginPath(); c.moveTo(0, -s * 0.16); c.lineTo(0, s * 0.16); c.stroke(); });

    // the D-pad ring and OK
    const dp = at(470, 1334);
    const ringPts = [[108, -6], [108, 14], [104, 19], [58, 19], [54, 14], [54, -6]].map(([x, y]) => new THREE.Vector2(x!, y!));
    const ringG = new THREE.LatheGeometry(ringPts, 72); ringG.rotateX(Math.PI / 2); ringG.computeVertexNormals();
    const ring = new THREE.Mesh(ringG, std('#25252d', 0.45, 0.15));
    this.dpad.position.copy(dp);
    this.dpad.add(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const t = glyph(24, (c, s) => { line(c, '#a9a7a2', 1); c.beginPath(); c.moveTo(0, -s * 0.7); c.lineTo(s * 0.62, s * 0.42); c.lineTo(-s * 0.62, s * 0.42); c.closePath(); c.fill(); }, 20);
      t.position.set(Math.sin(a) * 82, Math.cos(a) * 82, 20);
      t.rotation.z = -a;
      this.dpad.add(t);
    }
    r.add(this.dpad);
    this.pts.ok.copy(at(470, 1334, 24));
    this.pts.dn.set(dp.x, dp.y - 82, 24);
    this.okB.position.copy(dp);
    this.okB.add(button(44, 24, std('#4a4a55', 0.36, 0.2)), glyph(70, (c) => { c.fillStyle = '#f1eee8'; c.font = '900 92px Archivo-1000-900'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('OK', 0, 6); }, 25));
    r.add(this.okB);
  }

  update(p: Pose) {
    const tvOn = p.form === 'tv';
    this.tv.visible = tvOn;
    this.cardG.visible = !tvOn;
    const g = tvOn ? this.tv : this.cardG;
    g.rotation.set(p.rx, p.turn + p.ry, 0);
    g.position.set(W(TVX) + p.px, H(tvOn ? TVY : CARDY) - p.py, p.push);
    g.scale.setScalar(p.ps);
    (this.cardBody.material as THREE.MeshStandardMaterial).color.set(p.cardDark ? '#2a303c' : '#e9e5dd');
    const r = this.remote;
    r.rotation.set(TILT + 0.035 * p.home + 0.015 * p.okp, p.yaw, p.sway);
    r.position.set(W(HOME[0]), H(HOME[1]) - p.dropY - 9 * p.home - 4 * p.okp, 0);
    this.homeB.position.z = -19 * p.home;
    this.okB.position.z = -15 * p.okp;
    // a D-pad "down": the ring tips in at the bottom
    this.dpad.rotation.x = 0.09 * p.dn;
    this.homeMat.emissiveIntensity = 0.1 + 0.55 * p.home;
    this.haloMat.opacity = 0.9 * p.home;
    this.irMat.emissiveIntensity = 2.4 * p.ir;
  }

  /** screen px of a point on the remote's face, in the current pose */
  project(k: 'home' | 'ok' | 'dn' | 'ir'): [number, number] {
    this.remote.updateMatrixWorld();
    const v = this.pts[k].clone().applyMatrix4(this.remote.matrixWorld).project(this.camera);
    return [(v.x + 1) * 540, (1 - v.y) * 960];
  }

  render(renderer: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget) {
    renderer.setRenderTarget(out);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }
}
