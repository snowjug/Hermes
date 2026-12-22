// The room: a walnut shelf against a plaster wall at night, a generic smart display (no logo), a mug, a plant, books, a small home
// server, a floor lamp, a tablet and a brick. One variable, `warm`, drives the colour script: 0 = the cold light of the ad screen,
// 1 = the amber light of the free one. Everything is a pure function of the state passed in.
import * as THREE from 'three';
import { TAU, hash, clamp, lerp, ease } from '@engine/util';
import { bake, rr, text, BLACK, BOLD } from '@ep/art';
import { drawScreen, SW, SH, type ScreenState } from '@ep/screen';

export type V3 = [number, number, number];
export interface RoomState {
  screen: ScreenState;
  warm: number;
  lamp: number;
  server: number;
  tablet: number;
  brick: number;
  dim: number;
  /** device hop (world units) and squash for hits */
  hop?: number;
  /** leave the floor lamp out of the tight opening shots */
  noLamp?: boolean;
  noMug?: boolean;
  noPlant?: boolean;
  /** brightness of the lamp's shade, if different from the light it gives */
  shade?: number;
  /** colour and strength of the screen's glow (the sunrise), instead of the warm / cold tint and `dim` */
  tint?: string;
  glow?: number;
}

const D2R = Math.PI / 180;
const COLD = new THREE.Color('#3F78FF');
const WARM = new THREE.Color('#FFA640');
const col = (hex: string) => new THREE.Color(hex);
const tex = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const lamb = (color: string, map?: THREE.Texture) => new THREE.MeshLambertMaterial({ color: col(color), map: map ?? null });

/** face of the wedge: centre and tilt (the front leans back 10 degrees) */
const TILT = Math.atan(0.30 / 1.66);
const FACE: V3 = [0, 0.879, 0.401];
const faceAt = (dx: number, dv: number, out: number): V3 => [dx, FACE[1] + dv * Math.cos(TILT) + out * Math.sin(TILT), FACE[2] - dv * Math.sin(TILT) + out * Math.cos(TILT)];

function woodTex() {
  return tex(bake(2048, 512, (c) => {
    c.fillStyle = '#4A2D1C'; c.fillRect(0, 0, 2048, 512);
    for (let i = 0; i < 420; i++) {
      const y = 512 * hash(i, 1, 7), a = 0.08 + 0.2 * hash(i, 2, 7);
      c.strokeStyle = hash(i, 3, 7) > 0.5 ? `rgba(20,10,4,${a})` : `rgba(160,104,62,${a})`;
      c.lineWidth = 1 + 7 * hash(i, 4, 7) ** 2;
      c.beginPath(); c.moveTo(-20, y);
      for (let x = 0; x <= 2068; x += 90) c.lineTo(x, y + 9 * Math.sin(x * 0.004 + i) + 4 * Math.sin(x * 0.013 + i * 3));
      c.stroke();
    }
    for (let k = 0; k < 5; k++) { const x = 2048 * hash(k, 8, 1), y = 512 * hash(k, 8, 2); for (let r = 6; r < 44; r += 7) { c.strokeStyle = 'rgba(24,12,5,0.35)'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(x, y, r * 2.6, r * 0.55, 0, 0, TAU); c.stroke(); } }
  }));
}
function plasterTex() {
  return tex(bake(1024, 640, (c) => {
    c.fillStyle = '#3A3029'; c.fillRect(0, 0, 1024, 640);
    for (let i = 0; i < 2600; i++) { const x = 1024 * hash(i, 5, 1), y = 640 * hash(i, 5, 2), r = 3 + 26 * hash(i, 5, 3) ** 3; c.fillStyle = hash(i, 5, 4) > 0.5 ? 'rgba(255,236,214,0.028)' : 'rgba(0,0,0,0.05)'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  }));
}
function fabricTex() {
  const t = tex(bake(256, 256, (c) => {
    c.fillStyle = '#34302E'; c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) { const v = hash(x, y, 9); c.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.18)'; c.fillRect(x + ((y / 4) % 2) * 2, y, 2, 2); }
  }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.6, 1.6);
  return t;
}
function brickTex() {
  return tex(bake(780, 300, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 300); g.addColorStop(0, '#99452F'); g.addColorStop(1, '#6E2C1C');
    c.fillStyle = g; c.fillRect(0, 0, 780, 300);
    for (let i = 0; i < 2600; i++) { const x = 780 * hash(i, 71, 1), y = 300 * hash(i, 71, 2), r = 1 + 4 * hash(i, 71, 3) ** 2; c.fillStyle = hash(i, 71, 4) > 0.45 ? 'rgba(30,8,4,0.38)' : 'rgba(255,180,140,0.14)'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    c.strokeStyle = 'rgba(60,20,10,0.55)'; c.lineWidth = 14; c.strokeRect(5, 5, 770, 290);
    c.strokeStyle = 'rgba(255,210,180,0.25)'; c.lineWidth = 6; c.beginPath(); c.moveTo(14, 14); c.lineTo(766, 14); c.stroke();
    c.strokeStyle = 'rgba(30,8,4,0.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(520, 0); c.lineTo(505, 44); c.lineTo(520, 70); c.lineTo(500, 118); c.stroke();
  }));
}
function brickTopTex() {
  return tex(bake(780, 330, (c) => {
    c.fillStyle = '#A4503A'; c.fillRect(0, 0, 780, 330);
    for (let i = 0; i < 900; i++) { c.fillStyle = 'rgba(40,12,6,0.25)'; c.fillRect(780 * hash(i, 73, 1), 330 * hash(i, 73, 2), 3, 3); }
    for (let k = 0; k < 3; k++) { const x = 160 + k * 230; rr(c, x - 62, 96, 124, 138, 40); c.fillStyle = '#4A1B0F'; c.fill(); c.strokeStyle = 'rgba(255,200,170,0.35)'; c.lineWidth = 5; c.stroke(); }
  }));
}
function glowTex() {
  return tex(bake(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, 'rgba(255,255,255,0.45)'); g.addColorStop(0.65, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  }));
}
function labelTex(s: string, sub: string) {
  return tex(bake(640, 200, (c) => {
    rr(c, 0, 0, 640, 200, 30); c.fillStyle = '#201B18'; c.fill();
    text(c, s, 320, 100, 58, BLACK, '#F4EBDD', 'center', 2);
    text(c, sub, 320, 162, 34, BOLD, '#FFB547', 'center', 3);
  }));
}
function roundRectShape(w: number, h: number, r: number) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function roundedBox(w: number, h: number, d: number, r: number) {
  const g = new THREE.ExtrudeGeometry(roundRectShape(w - 2 * r, h - 2 * r, r), { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -(d - 2 * r) / 2);
  return g;
}

export class Room {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 200);
  private screenCv = document.createElement('canvas');
  private screenCtx: CanvasRenderingContext2D;
  private screenTexture: THREE.CanvasTexture;
  private tabletCv = document.createElement('canvas');
  private tabletTexture: THREE.CanvasTexture;
  private hemi: THREE.HemisphereLight;
  private dir: THREE.DirectionalLight;
  private screenLight: THREE.PointLight;
  private lampLight: THREE.PointLight;
  private wallMat!: THREE.ShaderMaterial;
  private deskGlow: THREE.MeshBasicMaterial;
  private shadeMat: THREE.MeshBasicMaterial;
  private device = new THREE.Group();
  private server = new THREE.Group();
  private tablet = new THREE.Group();
  private brick = new THREE.Group();
  private mug: THREE.Group | null = null;
  private plant: THREE.Group | null = null;
  private lampGroup: THREE.Group | null = null;
  private leds: THREE.MeshBasicMaterial[] = [];

  constructor() {
    const S = 1.5;
    this.screenCv.width = SW * S; this.screenCv.height = SH * S;
    this.screenCtx = this.screenCv.getContext('2d', { willReadFrequently: true })!;
    this.screenTexture = tex(this.screenCv);
    this.tabletCv.width = SW; this.tabletCv.height = SH;
    this.tabletTexture = tex(this.tabletCv);
    const T = drawScreen; const tc = this.tabletCv.getContext('2d', { willReadFrequently: true })!;
    T(tc, { k: 'clock', photo: 0, time: '6:21' }, 0);

    const sc = this.scene;
    this.hemi = new THREE.HemisphereLight(col('#8C93B0'), col('#2A1B12'), 1.6); sc.add(this.hemi);
    this.dir = new THREE.DirectionalLight(col('#FFE6CC'), 1.1); this.dir.position.set(-5, 7, 6); sc.add(this.dir);
    this.screenLight = new THREE.PointLight(COLD.clone(), 14, 14, 1.6); this.screenLight.position.set(0, 1.0, 1.9); sc.add(this.screenLight);
    this.lampLight = new THREE.PointLight(col('#FFC27A'), 0, 18, 1.4); this.lampLight.position.set(-4.3, 3.0, -0.8); sc.add(this.lampLight);

    // wall: its own shader, so the screen's and the lamp's glows cost one pass (no big additive quads, no point lights on it)
    this.wallMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: plasterTex() }, uBase: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uLamp: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D map; uniform vec3 uBase, uGlow, uLamp; varying vec2 vUv; varying vec3 vW;
        float fall(float r) { return r < 0.3 ? mix(0.9, 0.45, r / 0.3) : r < 0.65 ? mix(0.45, 0.12, (r - 0.3) / 0.35) : r < 1.0 ? mix(0.12, 0.0, (r - 0.65) / 0.35) : 0.0; }
        void main() {
          vec3 alb = texture2D(map, vUv).rgb;
          float r = length((vW.xy - vec2(0.0, 1.4)) / vec2(5.5, 3.75));
          float l = length((vW.xy - vec2(-4.3, 2.9)) / vec2(2.7, 2.7));
          vec3 c = alb * (uBase + uGlow * 2.4 * exp(-r * r * 2.0)) + uGlow * fall(r) + uLamp * fall(l) + alb * uLamp * 3.0 * exp(-l * l);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(36, 20), this.wallMat); wall.position.set(0, 4, -2.45); sc.add(wall);
    const wood = woodTex();
    const shelfMats = [lamb('#8A6648'), lamb('#8A6648'), lamb('#FFFFFF', wood), lamb('#3A2415'), lamb('#C39A78', wood), lamb('#3A2415')];
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(18, 0.45, 4.6), shelfMats); shelf.position.set(0, -0.226, -0.1); sc.add(shelf);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(18, 0.05, 0.06), new THREE.MeshBasicMaterial({ color: col('#7A5338') })); lip.position.set(0, -0.012, 2.2); sc.add(lip);

    // the screen's light pool on the shelf
    const gt = glowTex();
    this.deskGlow = new THREE.MeshBasicMaterial({ map: gt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 });
    const dg = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.0), this.deskGlow); dg.rotation.x = -Math.PI / 2; dg.position.set(0, 0.004, 1.25); sc.add(dg);

    this.buildDevice();
    this.buildProps();
    this.buildServer();
    this.shadeMat = new THREE.MeshBasicMaterial({ color: col('#3A332C'), side: THREE.DoubleSide });
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 6, 12), lamb('#1A1716')); pole.position.y = 0.1; lamp.add(pole);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.92, 0.95, 28, 1, true), this.shadeMat); shade.position.y = 3.15; lamp.add(shade);
    lamp.position.set(-4.3, 0, -1.6); sc.add(lamp); this.lampGroup = lamp;
    this.buildTablet();
    this.buildBrick();
  }

  private buildDevice() {
    const shape = new THREE.Shape();
    shape.moveTo(0.44, 0.0); shape.lineTo(0.50, 0.04); shape.lineTo(0.20, 1.70);
    shape.quadraticCurveTo(0.14, 1.80, -0.02, 1.78);
    shape.bezierCurveTo(-0.62, 1.68, -1.0, 0.95, -1.0, 0.10);
    shape.lineTo(-0.9, 0.0); shape.closePath();
    const bt = 0.07, depth = 3.0 - 2 * bt;
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bt, bevelSize: 0.05, bevelSegments: 4, curveSegments: 20 });
    g.rotateY(-Math.PI / 2); g.translate(depth / 2, 0, 0);
    const body = new THREE.Mesh(g, [lamb('#3B3634', fabricTex()), lamb('#4A4440', fabricTex())]);
    this.device.add(body);
    const bezel = new THREE.Mesh(new THREE.ShapeGeometry(roundRectShape(2.88, 1.60, 0.12), 12), new THREE.MeshBasicMaterial({ color: col('#07070A') }));
    bezel.position.set(...faceAt(0, 0, 0.004)); bezel.rotation.x = -TILT; this.device.add(bezel);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 1.28), new THREE.MeshBasicMaterial({ map: this.screenTexture, toneMapped: false }));
    screen.position.set(...faceAt(0, -0.02, 0.012)); screen.rotation.x = -TILT; this.device.add(screen);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), new THREE.MeshBasicMaterial({ color: col('#1C2438') }));
    lens.position.set(...faceAt(0.0, 0.71, 0.013)); lens.rotation.x = -TILT; this.device.add(lens);
    const rim = new THREE.Mesh(new THREE.ShapeGeometry(roundRectShape(2.94, 1.66, 0.14), 12), lamb('#57504B'));
    rim.position.set(...faceAt(0, 0, 0.001)); rim.rotation.x = -TILT; this.device.add(rim);
    this.scene.add(this.device);
  }

  private buildProps() {
    const sc = this.scene;
    const mug = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.35, 0.84, 36), lamb('#E9DCC6')); body.position.y = 0.42; mug.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.025, 8, 36), lamb('#F4EBDD')); rim.rotation.x = Math.PI / 2; rim.position.y = 0.845; mug.add(rim);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.37, 32), lamb('#3A2012')); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.80; mug.add(coffee);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 10, 24, Math.PI * 1.25), lamb('#E9DCC6')); handle.position.set(-0.40, 0.45, 0); handle.rotation.z = Math.PI * 0.375; mug.add(handle);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.384, 0.374, 0.16, 36, 1, true), lamb('#B9481F')); band.position.y = 0.42; mug.add(band);
    mug.position.set(-3.15, 0, 0.45); sc.add(mug); this.mug = mug;
    const plant = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.33, 0.72, 28), lamb('#B0603A')); pot.position.y = 0.36; plant.add(pot);
    const leafG = new THREE.SphereGeometry(0.25, 12, 8); leafG.scale(1, 0.16, 0.56);
    const greens = ['#3F6A43', '#547F45', '#2F5838', '#6A9250'];
    for (let i = 0; i < 46; i++) {
      const leaf = new THREE.Mesh(leafG, lamb(greens[i % 4]!));
      const a = TAU * hash(i, 41, 1), r = 0.16 + 0.52 * hash(i, 41, 2), h = 0.78 + 1.05 * hash(i, 41, 3);
      leaf.position.set(Math.cos(a) * r, h, Math.sin(a) * r * 0.8);
      leaf.rotation.set((hash(i, 41, 4) - 0.5) * 1.2, -a, 0.3 + (hash(i, 41, 5) - 0.3) * 1.3);
      plant.add(leaf);
    }
    plant.position.set(3.95, 0, -0.75); sc.add(plant); this.plant = plant;
    const books = new THREE.Group();
    const cols = ['#31465C', '#8E3B2F', '#C9A66B'];
    let y = 0;
    for (let i = 0; i < 3; i++) { const h = [0.24, 0.2, 0.16][i]!; const b = new THREE.Mesh(new THREE.BoxGeometry(1.5 - i * 0.14, h, 0.95), lamb(cols[i]!)); b.position.set((i % 2) * 0.08, y + h / 2, 0); b.rotation.y = 0.12 * (i - 1); books.add(b); y += h; }
    books.position.set(-5.75, 0, -0.9); sc.add(books);
  }

  private buildServer() {
    const box = new THREE.Mesh(roundedBox(1.55, 0.52, 1.0, 0.09), lamb('#2A2F38')); box.position.y = 0.26; this.server.add(box);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.34), new THREE.MeshBasicMaterial({ map: labelTex('YOUR SERVER', 'HOME ASSISTANT'), toneMapped: false })); lab.position.set(0.14, 0.27, 0.501); this.server.add(lab);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.MeshBasicMaterial({ color: col('#39E58C') }); this.leds.push(m);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), m); led.position.set(-0.6 + i * 0.085, 0.27, 0.505); this.server.add(led);
    }
    this.server.position.set(2.75, 0, 0.15); this.scene.add(this.server);
  }

  private buildTablet() {
    const slab = new THREE.Mesh(roundedBox(2.6, 1.62, 0.12, 0.05), lamb('#1B1B1F')); slab.position.y = 0.83; this.tablet.add(slab);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: this.tabletTexture, toneMapped: false })); scr.position.set(0, 0.86, 0.065); this.tablet.add(scr);
    this.tablet.rotation.x = -0.14;
    this.tablet.position.set(-3.55, 0, 0.55); this.scene.add(this.tablet);
  }

  private buildBrick() {
    const front = new THREE.MeshLambertMaterial({ map: brickTex() });
    const end = lamb('#8C3C27'), top = new THREE.MeshLambertMaterial({ map: brickTopTex() });
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.02, 1.2), [end, end, top, end, front, end]);
    m.position.y = 0.51; this.brick.add(m);
    this.brick.position.set(0, 0, -0.05); this.brick.rotation.y = -0.16; this.scene.add(this.brick);
  }

  /** draw the device screen into its texture */
  setScreen(st: ScreenState, t: number) {
    const c = this.screenCtx;
    c.setTransform(1.5, 0, 0, 1.5, 0, 0); c.globalAlpha = 1;
    drawScreen(c, st, t);
    this.screenTexture.needsUpdate = true;
  }

  apply(st: RoomState, t: number) {
    const k = clamp(st.warm);
    const tint = st.tint ? col(st.tint) : COLD.clone().lerp(WARM, k);
    const dim = 1 - 0.72 * clamp(st.dim);
    const lit = st.screen.k === 'off' ? 0.08 : 1;
    const glow = st.glow ?? dim;
    this.screenLight.color.copy(tint); this.screenLight.intensity = 16 * glow * lit;
    this.deskGlow.color.copy(tint); this.deskGlow.opacity = 0.30 * glow * lit;
    this.hemi.color.set('#7282B8').lerp(col('#C9A78A'), k); this.hemi.intensity = lerp(1.35, 1.55, k) * dim;
    this.dir.color.set('#AFC0FF').lerp(col('#FFDDB8'), k); this.dir.intensity = lerp(0.8, 1.15, k) * dim;
    const lamp = clamp(st.lamp);
    if (this.lampGroup) this.lampGroup.visible = !st.noLamp;
    if (this.plant) this.plant.visible = !st.noPlant;
    this.lampLight.intensity = 34 * lamp * dim;
    this.shadeMat.color.set('#2E2823').lerp(col('#FFD9A0'), clamp(st.shade ?? lamp));
    // the wall's light: the same hemisphere + key light a Lambert wall would get, plus the two glows
    const base = this.hemi.color.clone().add(this.hemi.groundColor).multiplyScalar(0.5 * this.hemi.intensity)
      .add(this.dir.color.clone().multiplyScalar(this.dir.intensity * 0.57)).multiplyScalar(1 / Math.PI);
    const u = this.wallMat.uniforms;
    (u.uBase!.value as THREE.Color).copy(base);
    (u.uGlow!.value as THREE.Color).copy(tint).multiplyScalar((0.3 + 0.11 * k) * glow * lit);
    (u.uLamp!.value as THREE.Color).set('#FFC27A').multiplyScalar(0.5 * lamp * dim);
    this.server.visible = st.server > 0.001;
    this.server.position.x = lerp(7.4, 2.75, ease.inOutQuad(clamp(st.server)));
    this.leds.forEach((m, i) => { m.color.set(hash(i, Math.floor(t * 7), 3) > 0.3 ? '#39E58C' : '#0E3A24'); });
    // the mug slides out of the way, then the tablet slides in from the left
    const tb = clamp(st.tablet);
    this.tablet.visible = tb > 0.001;
    if (this.mug) {
      const out = ease.inOutQuad(clamp(tb / 0.6));
      this.mug.visible = !st.noMug;
      this.mug.position.set(lerp(-3.15, -6.6, out), 0, lerp(0.45, 1.3, out));
    }
    this.tablet.position.set(lerp(-7.2, -3.55, ease.inOutQuad(clamp((tb - 0.15) / 0.85))), 0, 0.55);
    this.brick.visible = st.brick > 0.5;
    this.device.visible = st.brick <= 0.5;
    this.device.position.y = st.hop ?? 0;
    this.brick.position.y = st.hop ?? 0;
  }

  /** world point to logical screen px for overlays */
  proj(p: V3, W = 1920, H = 1080) {
    const v = new THREE.Vector3(...p).project(this.cam);
    return { x: (v.x * 0.5 + 0.5) * W, y: (1 - (v.y * 0.5 + 0.5)) * H, vis: v.z < 1 };
  }
}

export interface CamKey { t: number; p: V3; l: V3; stop?: boolean }

/** A C1 camera path through the keys (Catmull-Rom style tangents; `stop` keys hold still). */
export function camAt(keys: CamKey[], t: number): { p: V3; l: V3 } {
  if (t <= keys[0]!.t) return { p: keys[0]!.p, l: keys[0]!.l };
  const last = keys[keys.length - 1]!;
  if (t >= last.t) return { p: last.p, l: last.l };
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1]!.t) i++;
  const a = keys[i]!, b = keys[i + 1]!, dt = b.t - a.t, u = (t - a.t) / dt;
  const vec = (k: CamKey) => [...k.p, ...k.l];
  const va = vec(a), vb = vec(b);
  const tan = (k: number, c: number) => {
    const K = keys[k]!; if (K.stop) return 0;
    const p = keys[Math.max(0, k - 1)]!, n = keys[Math.min(keys.length - 1, k + 1)]!, span = n.t - p.t;
    return span > 1e-6 ? (vec(n)[c]! - vec(p)[c]!) / span : 0;
  };
  const u2 = u * u, u3 = u2 * u;
  const out = va.map((v0, c) => (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * tan(i, c) * dt + (-2 * u3 + 3 * u2) * vb[c]! + (u3 - u2) * tan(i + 1, c) * dt);
  return { p: [out[0]!, out[1]!, out[2]!], l: [out[3]!, out[4]!, out[5]!] };
}
export const DEG = D2R;
