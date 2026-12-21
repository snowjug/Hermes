// The SolidCraft video's 3D set: a dark maker's bench (a procedural cutting-mat grid that falls to black, a warm pool of light under the part), the Pi case, warm key + cool rim + a
// little sky. Everything is built once; the plate moves it as a pure function of time. All of it is the channel's own ILLUSTRATION.
import * as THREE from 'three';
import { F } from '@engine/type';
import { CaseModel, OW, OD } from './sc_case';
import { GearAssembly, Bracket, PrintRig } from './sc_vignettes';

export type V3 = [number, number, number];

/** the cutting mat under the part: 360 x 260 mm, its edge, its print, and the dark bench around it */
export const MAT_W = 360, MAT_D = 260;
/** the mat's print (alpha only, 5 px per mm): an 8 mm margin band with the border line, ticks every 5 / 10 / 50 mm, centimetre numerals along the far and the left border, and a protractor
 *  (15-degree rays, four arcs, 5-degree ticks) in the near-left corner. The shader lights it like the grid, so it falls into the pool of light with it. */
function makeMatPrint(r: THREE.WebGLRenderer): THREE.CanvasTexture {
  const PPM = 5, W = MAT_W * PPM, H = MAT_D * PPM;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const X = (x: number) => (x + MAT_W / 2) * PPM, Y = (z: number) => (z + MAT_D / 2) * PPM;      // world mm (x right, z toward the viewer) -> canvas px
  const IN = 8, x0 = -MAT_W / 2 + IN, x1 = MAT_W / 2 - IN, z0 = -MAT_D / 2 + IN, z1 = MAT_D / 2 - IN;
  c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineCap = 'round';
  c.globalAlpha = 0.11; c.fillRect(0, 0, W, H);                                                  // the margin band
  c.globalCompositeOperation = 'destination-out'; c.globalAlpha = 1; c.fillRect(X(x0), Y(z0), X(x1) - X(x0), Y(z1) - Y(z0)); c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 0.95; c.lineWidth = 0.8 * PPM; c.strokeRect(X(x0), Y(z0), X(x1) - X(x0), Y(z1) - Y(z0));
  c.lineWidth = 0.4 * PPM;
  const tick = (mm: number) => (mm % 50 === 0 ? 7 : mm % 10 === 0 ? 4 : 2.2);
  for (let mm = 0; mm <= x1 - x0; mm += 5) for (const [zz, dir] of [[z0, 1], [z1, -1]] as [number, number][]) {
    c.globalAlpha = mm % 50 === 0 ? 0.95 : 0.6; c.beginPath(); c.moveTo(X(x0 + mm), Y(zz)); c.lineTo(X(x0 + mm), Y(zz + dir * tick(mm))); c.stroke();
  }
  for (let mm = 0; mm <= z1 - z0; mm += 5) for (const [xx, dir] of [[x0, 1], [x1, -1]] as [number, number][]) {
    c.globalAlpha = mm % 50 === 0 ? 0.95 : 0.6; c.beginPath(); c.moveTo(X(xx), Y(z1 - mm)); c.lineTo(X(xx + dir * tick(mm)), Y(z1 - mm)); c.stroke();
  }
  c.font = `600 ${6 * PPM}px "${F.mono(600)}"`; c.globalAlpha = 0.85;
  c.textAlign = 'center'; c.textBaseline = 'top';
  for (let mm = 20; mm <= x1 - x0 - 10; mm += 20) c.fillText(String(mm / 10), X(x0 + mm), Y(z0 + 8.5));       // along the far border, from the near-left corner's x
  c.textAlign = 'left'; c.textBaseline = 'middle';
  for (let mm = 20; mm <= z1 - z0 - 10; mm += 20) c.fillText(String(mm / 10), X(x0 + 8.5), Y(z1 - mm));       // along the left border, upward from the corner
  // the protractor: 0 degrees along the near border, 90 along the left border
  const cx = x0, cz = z1, P = (a: number, rad: number): [number, number] => [X(cx + rad * Math.cos(a)), Y(cz - rad * Math.sin(a))];
  c.lineWidth = 0.32 * PPM; c.globalAlpha = 0.6;
  for (const rad of [50, 80, 110, 140]) { c.beginPath(); c.arc(X(cx), Y(cz), rad * PPM, -Math.PI / 2, 0); c.stroke(); }
  for (let a = 0; a <= 90; a += 15) {
    const t = (a * Math.PI) / 180, [ax, ay] = P(t, 22), [bx, by] = P(t, a === 45 ? 178 : 140);
    c.globalAlpha = a % 45 === 0 ? 0.7 : 0.5; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
  }
  for (let a = 0; a <= 90; a += 5) { const t = (a * Math.PI) / 180, [ax, ay] = P(t, 140), [bx, by] = P(t, 140 - (a % 15 === 0 ? 4.5 : 2.4)); c.globalAlpha = 0.6; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); }
  c.font = `600 ${4.6 * PPM}px "${F.mono(600)}"`; c.globalAlpha = 0.75; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const a of [30, 45, 60]) { const [lx, ly] = P((a * Math.PI) / 180, 124); c.fillText(String(a), lx, ly); }
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/** a small studio for the reflections: a dark dome with a warm key softbox, a cool strip behind, an overhead strip and a dim warm kick (HDR values), prefiltered once */
function makeEnv(r: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), new THREE.MeshBasicMaterial({ color: 0x080a0d, side: THREE.BackSide })));
  const box = (w: number, h: number, x: number, y: number, z: number, c: number, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  box(34, 22, -28, 32, 22, 0xfff0dc, 6.5);
  box(10, 44, 36, 12, -22, 0x9fdcff, 4.5);
  box(46, 9, 0, 40, -12, 0xffffff, 2.2);
  box(26, 10, 12, 4, 40, 0xff9a50, 1.1);
  box(8, 46, -40, 8, 30, 0xfff0dc, 3.2);   // a tall strip left-front: a vertical gradient on the long faces
  box(44, 28, -18, -16, 36, 0xfff0dc, 0.8);   // a low wide panel (the mat's bounce): the vertical faces seen from above reflect the lower hemisphere
  const pm = new THREE.PMREMGenerator(r);
  const rt = pm.fromScene(s, 0.025);
  pm.dispose();
  s.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); if (m.material) (m.material as THREE.Material).dispose(); });
  return rt.texture;
}

const MAT_VERT = /* glsl */ `
varying vec3 vP;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
// a cutting mat: fine 5 mm grid, bold 25 mm grid, the pool of warm light under the part, black at the edges
const MAT_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uBase; uniform vec3 uLine; uniform vec3 uWarm; uniform vec2 uPool; uniform float uPoolK; uniform float uGlow; uniform float uMirror;
uniform sampler2D uPrint; uniform vec2 uMat;
varying vec3 vP;
float grid(vec2 p, float s, float w) {
  vec2 q = p / s; vec2 g = abs(fract(q - 0.5) - 0.5) / max(fwidth(q), vec2(1e-4));
  return 1.0 - smoothstep(w - 0.5, w + 0.5, min(g.x, g.y));
}
void main() {
  vec2 p = vP.xz;
  float d = length(p - uPool);
  float pool = exp(-d * d / (2.0 * 150.0 * 150.0));
  float minor = grid(p, 5.0, 0.8), major = grid(p, 25.0, 1.1);
  // the mat is a finite sheet on a darker bench; its print (border, ticks, numerals, protractor) is a texture lit like the grid
  vec2 ed = uMat * 0.5 - abs(p);
  float e = min(ed.x, ed.y), aa = max(fwidth(e), 1e-3);
  float onMat = smoothstep(-aa, aa, e);
  float lip = 1.0 - smoothstep(0.0, 2.0 * aa, abs(e));
  float pr = texture2D(uPrint, vec2(p.x / uMat.x + 0.5, 0.5 - p.y / uMat.y)).a * onMat;
  vec3 col = uBase * (mix(0.10, 0.20, onMat) + mix(0.40, 0.95, onMat) * pool);
  col += uLine * ((0.032 * minor + 0.095 * major) * onMat + 0.34 * pr + 0.07 * lip) * (0.25 + 1.4 * pool);
  col += uWarm * uGlow * exp(-d * d / (2.0 * 70.0 * 70.0));
  float fade = 1.0 - smoothstep(170.0, 480.0, d);
  float alpha = mix(uMirror, 1.0, smoothstep(30.0, 150.0, d));
  gl_FragColor = vec4(col * fade, alpha);
}`;

export class World {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(30, 16 / 9, 5, 3000);
  cs = new CaseModel();
  matMesh: THREE.Mesh;
  matU: { [k: string]: THREE.IUniform };
  key = new THREE.DirectionalLight(0xffe3c2, 2.7);
  rim = new THREE.DirectionalLight(0x74d7ff, 2.0);
  sky = new THREE.HemisphereLight(0x3b5560, 0x0a0a0c, 0.75);
  warm = new THREE.PointLight(0xff8a3a, 0, 260, 1.6);
  shadow: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  stage = new THREE.Group();
  gears: GearAssembly; bracket: Bracket; print: PrintRig;

  constructor(r: THREE.WebGLRenderer, theme: { ink2: [number, number, number]; ash: [number, number, number]; acid: [number, number, number] }) {
    this.scene.environment = makeEnv(r); this.scene.environmentIntensity = 1.0; r.localClippingEnabled = true;
    this.matU = {
      uBase: { value: new THREE.Vector3(...theme.ink2) }, uLine: { value: new THREE.Vector3(...theme.ash) }, uWarm: { value: new THREE.Vector3(...theme.acid) },
      uPool: { value: new THREE.Vector2(0, 0) }, uPoolK: { value: 1 }, uGlow: { value: 0 }, uMirror: { value: 0.74 },
      uPrint: { value: makeMatPrint(r) }, uMat: { value: new THREE.Vector2(MAT_W, MAT_D) },
    };
    this.matMesh = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: MAT_VERT, fragmentShader: MAT_FRAG, uniforms: this.matU, transparent: true, depthWrite: false }));
    this.matMesh.position.y = -0.02; this.matMesh.renderOrder = -2;
    this.scene.add(this.matMesh);
    // the contact shadow of the part on the mat: a soft rounded rectangle
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    const c = cv.getContext('2d')!;
    const g = c.createRadialGradient(256, 256, 40, 256, 256, 250); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 512, 512);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    this.shadowMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9 });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.shadowMat);
    this.shadow.renderOrder = -1; this.shadow.position.y = 0.01; this.shadow.scale.set(OW * 1.9, 1, OD * 1.9);
    this.scene.add(this.shadow);
    this.gears = new GearAssembly(); this.bracket = new Bracket(); this.print = new PrintRig(this.cs);
    this.stage.add(this.cs.group, this.gears.group, this.bracket.group, this.print.group);
    this.scene.add(this.stage, this.print.light);
    this.key.position.set(-90, 150, 110); this.key.target.position.set(0, 0, 0);
    this.rim.position.set(130, 70, -150); this.rim.target.position.set(0, 10, 0);
    this.warm.position.set(0, 60, 40);
    this.scene.add(this.key, this.key.target, this.rim, this.rim.target, this.sky, this.warm);
  }

  /** draw the part's reflection (flipped under the mat), then the scene: the mat is semi-transparent near the part */
  render(r: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget, mirror = true) {
    r.setRenderTarget(out);
    if (mirror) {
      this.matMesh.visible = false; const sh = this.shadow.visible; this.shadow.visible = false;
      const pl = this.print.plane, n0 = pl.normal.clone();
      this.stage.scale.y = -1; this.stage.position.y = -0.04;
      pl.normal.set(0, 1, 0);                                  // the reflection is clipped from below, at the mirrored height
      r.render(this.scene, this.cam);
      pl.normal.copy(n0);
      this.stage.scale.y = 1; this.stage.position.y = 0;
      this.matMesh.visible = true; this.shadow.visible = sh;
    }
    r.render(this.scene, this.cam);
  }

  /** world point -> screen px (logical 1920x1080), after the camera was posed and its matrices updated */
  scr(p: V3, W = 1920, H = 1080): [number, number, number] {
    const v = new THREE.Vector3(...p).project(this.cam);
    return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H, v.z];
  }
}
