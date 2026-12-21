// pav.ts: the buildings of the Ladybird video's city (theme `isocity`). One pavilion per process kind of Documentation/ProcessArchitecture.md
// (the plot layout, names and executables are the docs' table; the silhouettes are the channel's own ILLUSTRATION).
// Every pavilion is a Group on a plot of the baseplate: a body with a window texture (emissive, accent coloured, switched on by `lit`), a few "hot"
// parts (unlit emissive rings, lenses, beacons: HDR so the post bloom catches them) and some spinning parts.
import * as THREE from 'three';
import { hash, TAU } from '@engine/util';

export const INK = '#060A14', INK2 = '#0C1426', GRAPH = '#1B2745', ASH = '#7A88B0', BONE = '#EAF0FF', SIG = '#3FD7FF', EMB = '#FFB347', RED = '#FF4D6A', MINT = '#8CFFB4';
export const ACC: Record<string, string> = {
  ui: '#FFB347', hub: '#3FD7FF', gpu: '#FF6FD8', ren: '#7C8CFF', renB: '#B488FF', net: '#5BF28A', img: '#FFE066',
  media: '#FF8A4C', audio: '#C58BFF', cam: '#4FE3C1', video: '#C8F25C', rtc: '#7FD4FF',
};

export interface PlotSpec {
  id: string; name: string; exec: string; role: string;
  x: number; z: number; w: number; d: number;
  /** height of the label anchor above the ground */
  top: number;
}
/** the plots (x right, z towards the camera). Ground y = 0. 11 kinds of process + the second renderer that appears for the site-isolation beat. */
export const PLOTS: PlotSpec[] = [
  { id: 'hub', name: 'HUB', exec: 'ladybird-hub', role: 'launches and connects the rest', x: 0, z: 0, w: 3.6, d: 3.6, top: 7.6 },
  { id: 'ui', name: 'UI', exec: 'ladybird', role: 'the app: windows, tabs, menus', x: -9.5, z: 5.6, w: 5.8, d: 3.4, top: 3.9 },
  { id: 'gpu', name: 'COMPOSITOR', exec: 'ladybird-gpu', role: 'turns what renderers record into pixels', x: 9.5, z: 5.6, w: 4.6, d: 3.8, top: 4.2 },
  { id: 'ren', name: 'WEBCONTENT', exec: 'ladybird-render', role: 'a renderer: your page, LibWeb + LibJS', x: -9.5, z: -5.6, w: 4.0, d: 4.0, top: 4.6 },
  { id: 'net', name: 'REQUESTSERVER', exec: 'ladybird-net', role: 'network requests and DNS', x: 9.5, z: -5.6, w: 2.6, d: 2.6, top: 6.0 },
  { id: 'img', name: 'IMAGEDECODER', exec: 'ladybird-image', role: 'decodes images, strongly sandboxed', x: 4.6, z: 9.6, w: 3.4, d: 3.4, top: 3.9 },
  { id: 'media', name: 'MEDIASERVER', exec: 'ladybird-media', role: 'plays media', x: -4.4, z: 9.6, w: 4.2, d: 3.2, top: 4.6 },
  { id: 'audio', name: 'AUDIOSERVER', exec: 'ladybird-audio', role: 'talks to the sound devices', x: -4.6, z: -9.6, w: 4.0, d: 2.4, top: 3.9 },
  { id: 'rtc', name: 'WEBRTCCLIENT', exec: 'ladybird-webrtc', role: 'runs the WebRTC connections', x: 4.6, z: -9.6, w: 3.0, d: 3.0, top: 5.2 },
  { id: 'cam', name: 'CAMERASERVER', exec: 'ladybird-camera', role: 'opens cameras, only when allowed', x: 16.4, z: 5.6, w: 2.6, d: 2.6, top: 3.4 },
  { id: 'video', name: 'VIDEODECODERSERVER', exec: 'ladybird-video', role: 'decodes compressed video', x: 16.4, z: -5.6, w: 3.4, d: 3.4, top: 4.4 },
  { id: 'renB', name: 'WEBCONTENT', exec: 'ladybird-render', role: 'a second renderer: another site', x: -16.4, z: -5.6, w: 4.0, d: 4.0, top: 4.6 },
];

export interface Hot { mat: THREE.MeshBasicMaterial; base: THREE.Color; k: number }
export interface Pav {
  spec: PlotSpec;
  acc: THREE.Color;
  /** outer group at the plot; `rise` scales `body` from the ground */
  root: THREE.Group;
  body: THREE.Group;
  glow: THREE.MeshLambertMaterial[];
  hot: Hot[];
  spin: { o: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number; phase: number }[];
  /** parts that bob (y offset amplitude, speed) */
  bob: { o: THREE.Object3D; y0: number; amp: number; speed: number; phase: number }[];
  /** the world point above the building where its label hangs */
  anchor: THREE.Vector3;
  /** the radius of the sandbox dome around it */
  domeR: number;
}

// ---------------------------------------------------------------------------- textures
function tex(cv: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}
/** a grid of lit windows (white on black: the emissive map; the material's emissive colour tints it) */
export function windowTex(cols: number, rows: number, seed: number, lit = 0.62, cell = 16) {
  const cv = document.createElement('canvas');
  cv.width = cols * cell; cv.height = rows * cell;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const on = hash(x, y, seed) < lit;
    const a = on ? 0.5 + 0.5 * hash(x, y, seed + 7) : 0.07;
    c.fillStyle = `rgba(255,255,255,${a})`;
    c.fillRect(x * cell + 3, y * cell + 3, cell - 6, cell - 6);
  }
  return tex(cv);
}
/** the UI building's screen: an ILLUSTRATION of a browser window (tabs, an address bar, a page of blocks) */
export function browserTex(acc: string) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 448;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#0B1226'; c.fillRect(0, 0, 1024, 448);
  c.fillStyle = '#16213F'; c.fillRect(0, 0, 1024, 64);
  for (let i = 0; i < 3; i++) { c.fillStyle = ['#FF5F57', '#FEBC2E', '#28C840'][i]!; c.beginPath(); c.arc(34 + i * 30, 32, 9, 0, TAU); c.fill(); }
  c.fillStyle = '#243459'; c.beginPath(); c.roundRect(150, 12, 220, 44, 12); c.fill();
  c.fillStyle = '#1B2745'; c.beginPath(); c.roundRect(384, 12, 200, 44, 12); c.fill();
  c.fillStyle = '#0B1226'; c.beginPath(); c.roundRect(40, 84, 944, 52, 26); c.fill();
  c.fillStyle = acc; c.beginPath(); c.arc(76, 110, 10, 0, TAU); c.fill();
  c.fillStyle = '#9FB0D8'; c.fillRect(104, 104, 260, 12);
  c.fillStyle = '#EAF0FF'; c.fillRect(60, 168, 520, 34); c.fillStyle = '#9FB0D8'; c.fillRect(60, 220, 420, 14); c.fillRect(60, 246, 470, 14);
  c.fillStyle = acc; c.beginPath(); c.roundRect(60, 290, 170, 52, 14); c.fill();
  c.fillStyle = '#1F2D52'; c.beginPath(); c.roundRect(640, 160, 300, 200, 18); c.fill();
  c.fillStyle = '#2C3E73'; c.fillRect(660, 180, 260, 110); c.fillStyle = '#3A508F'; c.fillRect(660, 306, 190, 16); c.fillRect(660, 334, 120, 12);
  return tex(cv);
}
export function photoTex() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 320); g.addColorStop(0, '#2B3A7A'); g.addColorStop(0.6, '#FF9A5C'); g.addColorStop(1, '#FFD27A');
  c.fillStyle = g; c.fillRect(0, 0, 512, 320);
  c.fillStyle = '#0E1530'; c.beginPath(); c.moveTo(0, 320); c.lineTo(0, 230); c.lineTo(120, 170); c.lineTo(220, 240); c.lineTo(330, 150); c.lineTo(450, 250); c.lineTo(512, 210); c.lineTo(512, 320); c.fill();
  c.fillStyle = '#FFF2C4'; c.beginPath(); c.arc(380, 90, 34, 0, TAU); c.fill();
  return tex(cv);
}
export function playTex() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 288;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#1A0F10'; c.fillRect(0, 0, 512, 288);
  const g = c.createRadialGradient(256, 144, 10, 256, 144, 260); g.addColorStop(0, '#FF8A4C'); g.addColorStop(1, '#2A1410'); c.fillStyle = g; c.fillRect(0, 0, 512, 288);
  c.fillStyle = '#FFF3E8'; c.beginPath(); c.moveTo(220, 90); c.lineTo(220, 198); c.lineTo(310, 144); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(40, 250, 432, 8); c.fillStyle = '#FFF3E8'; c.fillRect(40, 250, 190, 8);
  return tex(cv);
}

// ---------------------------------------------------------------------------- builders
const col = (hex: string) => new THREE.Color(hex);
const LAMB = (hex: string) => new THREE.MeshLambertMaterial({ color: col(hex) });

class Builder {
  P: Pav;
  constructor(spec: PlotSpec) {
    const acc = col(ACC[spec.id]!);
    const root = new THREE.Group(), body = new THREE.Group();
    root.position.set(spec.x, 0, spec.z); root.add(body);
    this.P = { spec, acc, root, body, glow: [], hot: [], spin: [], bob: [], anchor: new THREE.Vector3(spec.x, spec.top, spec.z), domeR: Math.max(spec.w, spec.d) * 0.66 + 0.55 };
  }
  add(o: THREE.Object3D) { this.P.body.add(o); return o; }
  box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
    const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y + h / 2, z); this.add(me); return me;
  }
  cyl(rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 28) {
    const me = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); me.position.set(x, y + h / 2, z); this.add(me); return me;
  }
  /** an emissive window body: [side, side, roof, floor, side, side] */
  tower(w: number, h: number, d: number, cols: number, rows: number, seed: number, x = 0, y = 0, z = 0, lit = 0.62, accHex?: string) {
    const emis = col(accHex ?? ACC[this.P.spec.id]!);
    const wt = windowTex(cols, rows, seed, lit);
    const side = new THREE.MeshLambertMaterial({ color: col('#121B36'), emissive: emis, emissiveMap: wt, emissiveIntensity: 0 });
    const roof = LAMB('#1C2A52'), floor = LAMB('#0A1022');
    this.P.glow.push(side);
    return this.box(w, h, d, [side, side, roof, floor, side, side], x, y, z);
  }
  hotMat(hex: string, k = 2.2) {
    const m = new THREE.MeshBasicMaterial({ color: col(hex).multiplyScalar(k) });
    this.P.hot.push({ mat: m, base: col(hex), k });
    return m;
  }
  slab(h = 0.22, padW = 0.7) {
    const s = this.P.spec;
    return this.box(s.w + padW, h, s.d + padW, LAMB('#17224A'));
  }
  spin(o: THREE.Object3D, axis: 'x' | 'y' | 'z', speed: number, phase = 0) { this.P.spin.push({ o, axis, speed, phase }); }
  bob(o: THREE.Object3D, amp: number, speed: number, phase = 0) { this.P.bob.push({ o, y0: o.position.y, amp, speed, phase }); }
}

export function buildPavilion(spec: PlotSpec): Pav {
  const B = new Builder(spec);
  const hex = ACC[spec.id]!;
  const gr = LAMB('#24325F'), steel = LAMB('#5C6C9C'), dark = LAMB('#0E1630');
  B.slab();
  switch (spec.id) {
    case 'hub': {
      B.cyl(2.5, 2.8, 0.32, LAMB('#1E2B57'), 0, 0.22);
      B.tower(2.1, 5.6, 2.1, 6, 18, 11, 0, 0.5);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.07, 10, 64), B.hotMat(hex, 2.4)); ring.rotation.x = Math.PI / 2; ring.position.y = 3.3; B.add(ring); B.bob(ring, 0.24, 0.9, 0);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.05, 10, 64), B.hotMat(hex, 2.0)); ring2.rotation.x = Math.PI / 2; ring2.position.y = 4.7; B.add(ring2); B.bob(ring2, 0.2, 1.1, 2.1);
      B.box(1.3, 0.9, 1.3, steel, 0, 6.1);
      B.cyl(0.07, 0.1, 1.4, steel, 0, 7.0, 0, 10);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), B.hotMat('#FFFFFF', 3.0)); beacon.position.y = 8.5; B.add(beacon); B.bob(beacon, 0.06, 2.0);
      for (const [px, pz] of [[1.9, 1.9], [-1.9, 1.9], [1.9, -1.9], [-1.9, -1.9]] as [number, number][]) {
        B.cyl(0.14, 0.18, 1.0, steel, px, 0.3, pz, 12);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), B.hotMat(hex, 2.4)); tip.position.set(px, 1.5, pz); B.add(tip);
      }
      break;
    }
    case 'ui': {
      B.tower(5.2, 1.5, 2.8, 12, 3, 21, 0, 0.22);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.1), new THREE.MeshBasicMaterial({ map: browserTex(hex), toneMapped: false }));
      scr.position.set(0, 2.95, 0.25); scr.rotation.x = -0.32; B.add(scr);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.07, 0.07), B.hotMat(hex, 2.4)); rim.position.set(0, 1.93, 0.92); B.add(rim);
      B.box(0.5, 0.9, 0.3, steel, -1.6, 1.7, -0.15); B.box(0.5, 0.9, 0.3, steel, 1.6, 1.7, -0.15);
      break;
    }
    case 'gpu': {
      B.tower(4.0, 1.8, 3.2, 9, 3, 31, 0, 0.22);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.18, 40), B.hotMat(hex, 1.5)); lens.position.set(0, 2.15, 0); B.add(lens);
      const lensIn = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.2, 40), dark); lensIn.position.set(0, 2.17, 0); B.add(lensIn);
      for (let i = 0; i < 3; i++) {
        const pm = B.hotMat(['#FF6FD8', '#7C8CFF', '#3FD7FF'][i]!, 1.6); pm.transparent = true; pm.opacity = 0.8;
        const plate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 1.6), pm);
        plate.position.set(0, 3.0 + i * 0.45, 0); B.add(plate); B.spin(plate, 'y', 0.35 * (i % 2 ? -1 : 1), i * 0.8); B.bob(plate, 0.05, 1.4, i);
      }
      B.cyl(0.18, 0.22, 0.8, steel, -1.5, 2.0, -1.0, 10); B.cyl(0.18, 0.22, 0.8, steel, 1.5, 2.0, -1.0, 10);
      break;
    }
    case 'ren':
    case 'renB': {
      B.tower(3.4, 2.2, 3.4, 8, 5, spec.id === 'ren' ? 41 : 43, 0, 0.22);
      B.box(3.0, 0.5, 3.0, gr, 0, 2.42); B.box(2.4, 0.5, 2.4, LAMB('#2B3C72'), 0, 2.92); B.box(1.7, 0.5, 1.7, LAMB('#34488A'), 0, 3.42);
      B.cyl(0.26, 0.3, 1.5, steel, 1.0, 2.42, -1.0, 12);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 16), B.hotMat(hex, 2.5)); cap.position.set(1.0, 3.98, -1.0); B.add(cap);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.06), B.hotMat(hex, 1.5)); door.position.set(0, 0.8, 1.72); B.add(door);
      break;
    }
    case 'net': {
      B.tower(1.4, 3.8, 1.4, 4, 12, 51, 0, 0.22);
      B.cyl(0.14, 0.14, 1.0, steel, 0, 4.0, 0, 10);
      const dishG = new THREE.Group(); dishG.position.set(0, 4.9, 0);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(1.15, 28, 10, 0, TAU, 0, 1.0), new THREE.MeshLambertMaterial({ color: col('#9FB0D8'), side: THREE.DoubleSide }));
      dish.rotation.x = -0.9; dishG.add(dish);
      const feed = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), B.hotMat(hex, 3)); feed.position.set(0, 0.62, 0.6); dishG.add(feed);
      B.add(dishG); B.spin(dishG, 'y', 0.6);
      for (const [ax, az] of [[0.5, 0.5], [-0.5, 0.5], [0.0, -0.6]] as [number, number][]) {
        B.cyl(0.03, 0.03, 1.2, steel, ax, 4.0, az, 6);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), B.hotMat(hex, 3)); tip.position.set(ax, 5.25, az); B.add(tip);
      }
      break;
    }
    case 'img': {
      B.tower(3.0, 1.7, 3.0, 7, 3, 61, 0, 0.22);
      B.box(1.2, 1.3, 0.12, dark, 0, 0.22, 1.52);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 10, 40, Math.PI), B.hotMat(hex, 2.4)); arch.position.set(0, 1.9, 0); B.add(arch);
      const photo = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.06), new THREE.MeshBasicMaterial({ map: photoTex(), toneMapped: false, side: THREE.DoubleSide }));
      photo.position.set(0, 2.55, 0); B.add(photo); B.bob(photo, 0.07, 1.3);
      B.box(0.14, 0.7, 0.14, steel, -1.15, 1.92); B.box(0.14, 0.7, 0.14, steel, 1.15, 1.92);
      break;
    }
    case 'media': {
      B.tower(3.8, 2.0, 2.8, 9, 4, 71, 0, 0.22);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.9), new THREE.MeshBasicMaterial({ map: playTex(), toneMapped: false }));
      screen.position.set(0, 3.55, 0.2); screen.rotation.x = -0.12; B.add(screen);
      B.box(3.6, 0.1, 0.1, steel, 0, 2.62, 0.2); B.cyl(0.16, 0.2, 0.6, steel, 0, 2.22, -0.8, 10);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), B.hotMat(hex, 3)); lamp.position.set(0, 2.95, -0.8); B.add(lamp);
      break;
    }
    case 'audio': {
      for (const sx of [-1.0, 1.0]) {
        B.tower(1.5, 2.5, 1.5, 3, 6, 81 + sx * 3, sx, 0.22, 0, 0.5);
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 28), B.hotMat(hex, 2.0)); cone.rotation.x = Math.PI / 2; cone.position.set(sx, 1.9, 0.8); B.add(cone);
        const cone2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 20), B.hotMat('#FFFFFF', 2.5)); cone2.rotation.x = Math.PI / 2; cone2.position.set(sx, 1.9, 0.82); B.add(cone2);
      }
      break;
    }
    case 'cam': {
      B.cyl(1.0, 1.1, 1.8, LAMB('#121B36'), 0, 0.22, 0, 24);
      B.tower(1.5, 0.9, 1.5, 4, 2, 91, 0, 2.0);
      const lensb = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.6, 24), steel); lensb.rotation.x = Math.PI / 2; lensb.position.set(0, 1.5, 1.05); B.add(lensb);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.05, 8, 32), B.hotMat(hex, 2.4)); ring.position.set(0, 1.5, 1.38); B.add(ring);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.5, 28), B.hotMat('#0E3A36', 1.0)); glass.position.set(0, 1.5, 1.39); B.add(glass);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), B.hotMat(RED, 3)); led.position.set(0.8, 2.6, 0.6); B.add(led);
      break;
    }
    case 'video': {
      B.tower(2.8, 1.2, 2.8, 6, 2, 101, 0, 0.22);
      for (const sx of [-0.8, 0.8]) {
        const reel = new THREE.Group(); reel.position.set(sx, 2.7, 0);
        const rg = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.13, 10, 40), B.hotMat(hex, 2.0)); reel.add(rg);
        const hubm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.22, 16), steel); hubm.rotation.x = Math.PI / 2; reel.add(hubm);
        for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.1), steel); sp.rotation.z = (i * Math.PI) / 3; reel.add(sp); }
        B.add(reel); B.spin(reel, 'z', sx < 0 ? 0.9 : -0.9);
        B.box(0.12, 1.1, 0.12, steel, sx, 1.42, 0);
      }
      break;
    }
    case 'rtc': {
      B.tower(1.2, 1.4, 1.2, 3, 3, 111, 0, 0.22);
      B.cyl(0.1, 0.14, 3.2, steel, 0, 1.4, 0, 10);
      for (const [dy, dx, rz, sc] of [[3.9, 0.3, -0.5, 1.0], [3.0, -0.3, 0.6, 0.7]] as [number, number, number, number][]) {
        const dish = new THREE.Mesh(new THREE.ConeGeometry(0.75 * sc, 0.55 * sc, 24, 1, true), new THREE.MeshLambertMaterial({ color: col('#9FB0D8'), side: THREE.DoubleSide }));
        dish.position.set(dx, dy, 0); dish.rotation.z = rz; dish.rotation.x = -0.4; B.add(dish);
      }
      for (let i = 0; i < 3; i++) {
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.9 + i * 0.5, 0.035, 6, 24, 1.1), B.hotMat(hex, 2.0)); arc.position.set(0.3, 3.9, 0.3); arc.rotation.set(-0.4, 0.4, -0.6 + 0.9); B.add(arc); B.bob(arc, 0.04, 2.2, i);
      }
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), B.hotMat(hex, 3)); tip.position.set(0, 4.8, 0); B.add(tip);
      break;
    }
    default: break;
  }
  return B.P;
}

/** the three engines of the hook: tall dark monoliths on the far row (text labels are drawn by the plate) */
export function buildMonolith(x: number, z: number, w: number, h: number, seed: number, accHex: string) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const wt = windowTex(Math.max(3, Math.round(w * 2)), Math.round(h * 2.2), seed, 0.5, 14);
  const side = new THREE.MeshLambertMaterial({ color: col('#10182F'), emissive: col(accHex), emissiveMap: wt, emissiveIntensity: 0.45 });
  const top = LAMB('#1A2547'), floor = LAMB('#0A1022');
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), [side, side, top, floor, side, side]); m.position.y = h / 2; g.add(m);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.12, w + 0.14), new THREE.MeshBasicMaterial({ color: col('#9FB0D8').multiplyScalar(0.8) })); cap.position.y = h + 0.06; g.add(cap);
  return { g, side };
}
