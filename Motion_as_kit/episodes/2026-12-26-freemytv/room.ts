// The night living room in 3D: wall, window, floor lamp, TV on a low unit, coffee table with a laptop, sofa in the foreground.
// Unlit materials with painted gradients (cheap in software WebGL); the light spill takes the colour of whatever the TV shows.
import * as THREE from 'three';
import { clamp, hash, lerp, TAU } from '@engine/util';

export const TVW = 6.4, TVH = 3.6, TVY = 0.25;

const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  draw(c);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return { tex: t, ctx: c, canvas: cv };
};
const flat = (col: string, o: Partial<THREE.MeshBasicMaterialParameters> = {}) => new THREE.MeshBasicMaterial({ color: col, toneMapped: false, ...o });
const box = (w: number, h: number, d: number, faces: string | string[], x: number, y: number, z: number) => {
  const mats = Array.isArray(faces) ? faces.map((c) => flat(c)) : flat(faces);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
  m.position.set(x, y, z);
  return m;
};
/** box faces: right, left, top, bottom, front, back */
const lit = (base: string, top: string, side: string) => [side, side, top, side, base, side];
function roundedBox(w: number, h: number, d: number, r: number, col: string, x: number, y: number, z: number) {
  const s = new THREE.Shape(), x0 = -w / 2, y0 = -h / 2;
  s.moveTo(x0 + r, y0); s.lineTo(x0 + w - r, y0); s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r); s.lineTo(x0 + w, y0 + h - r); s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  s.lineTo(x0 + r, y0 + h); s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -d / 2);
  const m = new THREE.Mesh(g, flat(col)); m.position.set(x, y, z);
  return m;
}
const radial = () => canvasTex(256, 256, (c) => {
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `rgba(255,255,255,${Math.exp(-((i / 10) ** 2) * 4.2) * (1 - (i / 10) ** 4)})`);
  c.fillStyle = g; c.fillRect(0, 0, 256, 256);
}).tex;
const glowPlane = (tex: THREE.Texture, w: number, h: number, col: string, op: number) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  return m;
};

export interface Room {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  screen: THREE.Mesh;
  layer: THREE.Mesh;
  laptop: THREE.Group;
  setScreens(main: THREE.Texture, alt: THREE.Texture): void;
  /** light spill of the TV: colour and strength 0..1.5; lamp 0..1; sky 0 = dusk, 1 = night */
  light(col: string, k: number, lamp: number): void;
  sky(night: number): void;
  look(cam: Cam): void;
  project(x: number, y: number, z?: number): [number, number];
  setLaptop(k: number): void;
}
export interface Cam { x: number; y: number; z: number; d: number; yaw: number; pitch: number }

export function makeRoom(): Room {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 80);
  const glow = radial();

  // wall
  const wall = canvasTex(1280, 640, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 640); g.addColorStop(0, '#141a31'); g.addColorStop(0.7, '#10142a'); g.addColorStop(1, '#0a0d1b');
    c.fillStyle = g; c.fillRect(0, 0, 1280, 640);
    for (let x = 0; x < 1280; x += 64) { c.fillStyle = 'rgba(255,255,255,0.018)'; c.fillRect(x, 0, 2, 640); }
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(255,255,255,${0.012 * hash(i, 2)})`; c.fillRect(hash(i, 3) * 1280, hash(i, 4) * 640, 2, 2); }
    // baseboard
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, 610, 1280, 30);
  });
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(26, 12), new THREE.MeshBasicMaterial({ map: wall.tex, toneMapped: false }));
  wm.position.set(0, 3, -0.3); scene.add(wm);

  // floor
  const floor = canvasTex(1024, 512, (c) => {
    for (let row = 0; row < 16; row++) {
      let x = -hash(row, 9) * 200;
      while (x < 1024) {
        const w = 180 + 220 * hash(row, Math.floor(x) + 11);
        const l = 13 + 10 * hash(row + 3, Math.floor(x));
        c.fillStyle = `rgb(${l + 14},${l + 6},${l})`; c.fillRect(x, row * 32, w - 2, 31);
        x += w;
      }
    }
    const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, 'rgba(0,0,0,0.15)'); g.addColorStop(1, 'rgba(0,0,0,0.7)');
    c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
  });
  const fm = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), new THREE.MeshBasicMaterial({ map: floor.tex, toneMapped: false }));
  fm.rotation.x = -Math.PI / 2; fm.position.set(0, -3.0, 6.7); scene.add(fm);
  // rug
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 4.2), flat('#1b2040')); rug.rotation.x = -Math.PI / 2; rug.position.set(-0.3, -2.99, 3.6); scene.add(rug);
  const rug2 = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 3.6), flat('#232a4f')); rug2.rotation.x = -Math.PI / 2; rug2.position.set(-0.3, -2.98, 3.6); scene.add(rug2);

  // window with a sky that goes from dusk to night
  const sky = canvasTex(256, 340, () => {});
  let skyKey = -1;
  const paintSky = (night: number) => {
    const key = Math.round(clamp(night) * 40);
    if (key === skyKey) return;
    skyKey = key;
    const c = sky.ctx, n = key / 40;
    const mix = (a: number[], b: number[]) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i]!, n))).join(',')})`;
    const g = c.createLinearGradient(0, 0, 0, 340);
    g.addColorStop(0, mix([74, 66, 128], [8, 12, 34])); g.addColorStop(0.55, mix([196, 104, 124], [16, 24, 60])); g.addColorStop(1, mix([255, 172, 92], [34, 42, 86]));
    c.fillStyle = g; c.fillRect(0, 0, 256, 340);
    // sun sinks, moon rises
    if (n < 0.75) { c.fillStyle = `rgba(255,214,140,${1 - n})`; c.beginPath(); c.arc(178, 170 + 150 * n, 34, 0, TAU); c.fill(); }
    c.fillStyle = `rgba(236,240,255,${n})`; c.beginPath(); c.arc(70, 120 - 46 * n, 22, 0, TAU); c.fill();
    c.fillStyle = g; c.beginPath(); c.arc(80, 112 - 46 * n, 20, 0, TAU); c.fill();
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${n * (0.3 + 0.7 * hash(i, 41))})`; c.fillRect(hash(i, 42) * 256, hash(i, 43) * 200, 2, 2); }
    let x = 0;
    for (let i = 0; x < 256; i++) {
      const w = 22 + 26 * hash(i, 51), h = 50 + 90 * hash(i, 52);
      c.fillStyle = mix([52, 36, 62], [10, 12, 26]); c.fillRect(x, 340 - h, w - 2, h);
      for (let r = 0; r < h / 16 - 1; r++) for (let k = 0; k < w / 10 - 1; k++) if (hash(i * 31 + r, k) > 0.55 - 0.2 * n) { c.fillStyle = `rgba(255,208,128,${0.35 + 0.55 * n})`; c.fillRect(x + 4 + k * 9, 340 - h + 8 + r * 15, 4, 6); }
      x += w;
    }
    sky.tex.needsUpdate = true;
  };
  paintSky(1);
  const win = new THREE.Group();
  win.add(box(2.5, 3.2, 0.08, '#2b3150', 0, 0, -0.04));
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 2.94), new THREE.MeshBasicMaterial({ map: sky.tex, toneMapped: false })); pane.position.z = 0.02; win.add(pane);
  win.add(box(0.07, 2.94, 0.04, '#2b3150', 0, 0, 0.04)); win.add(box(2.24, 0.07, 0.04, '#2b3150', 0, 0.2, 0.04));
  win.add(box(2.7, 0.14, 0.3, lit('#333a5c', '#454d74', '#262b45'), 0, -1.66, 0.1));
  win.position.set(-6.0, 0.7, -0.2); scene.add(win);

  // TV unit and things on it
  scene.add(box(8.6, 0.72, 1.3, lit('#241c2c', '#3a2c38', '#181320'), 0, -2.26, 0.45));
  for (let i = 0; i < 3; i++) scene.add(box(2.6, 0.5, 0.02, '#2e2437', -2.75 + i * 2.75, -2.27, 1.11));
  for (let i = 0; i < 3; i++) scene.add(box(0.5, 0.04, 0.02, '#8a6a52', -2.75 + i * 2.75, -2.1, 1.13));
  for (const lx of [-3.9, 3.9]) scene.add(box(0.14, 0.4, 0.14, '#0e0a12', lx, -2.82, 0.9));
  scene.add(box(0.5, 0.34, 0.34, lit('#151823', '#262a3a', '#10121a'), -3.55, -1.73, 0.55));
  scene.add(box(0.7, 0.09, 0.42, lit('#7a3b3b', '#96504a', '#4f2727'), 3.05, -1.86, 0.55));
  scene.add(box(0.62, 0.08, 0.4, lit('#3b5a7a', '#4f76a0', '#263c52'), 3.08, -1.775, 0.55));
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.34, 16), flat('#9a5a3c')); pot.position.set(3.75, -1.73, 0.5); scene.add(pot);
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.7, 6), flat(i % 2 ? '#2f6b4f' : '#3d8462'));
    const a = -0.9 + (1.8 * i) / 8;
    leaf.position.set(3.75 + Math.sin(a) * 0.22, -1.33 - Math.abs(a) * 0.08, 0.5 + 0.05 * hash(i, 3)); leaf.rotation.z = -a; scene.add(leaf);
  }

  // the TV
  scene.add(box(TVW + 0.14, TVH + 0.14, 0.12, lit('#06070a', '#2a2e3a', '#14161d'), 0, TVY, -0.04));
  scene.add(box(0.5, 0.2, 0.1, '#10121a', 0, TVY - TVH / 2 - 0.12, -0.05));
  scene.add(box(1.8, 0.06, 0.6, lit('#14161f', '#2a2e3c', '#0c0d12'), 0, -1.87, 0.2));
  // soft contact shadows, so the TV stands on the unit and the unit on the floor
  const shadow = (w: number, d: number, x: number, y: number, z: number, op: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: glow, color: '#000000', transparent: true, opacity: op, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m);
  };
  shadow(3.6, 1.7, 0, -1.895, 0.35, 0.85);
  shadow(12, 3.6, 0, -2.965, 0.75, 0.8);
  const screenMat = new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffffff' });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(TVW, TVH), screenMat); screen.position.set(0, TVY, 0.03); scene.add(screen);
  const layerMat = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0 });
  const layer = new THREE.Mesh(new THREE.PlaneGeometry(TVW, TVH), layerMat); layer.position.set(0, TVY, 0.035); layer.visible = false; scene.add(layer);
  // a faint diagonal glare on the glass that slides as the camera turns
  const glare = canvasTex(512, 288, (c) => {
    const g = c.createLinearGradient(250, 0, 420, 190);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.45, 'rgba(255,255,255,0.5)'); g.addColorStop(0.55, 'rgba(255,255,255,0.1)'); g.addColorStop(0.68, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 512, 288);
  });
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(TVW, TVH), new THREE.MeshBasicMaterial({ map: glare.tex, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sheen.position.set(0, TVY, 0.045); scene.add(sheen);

  // floor lamp
  const lampG = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.08, 24), flat('#20222e')); base.position.y = -2.96; lampG.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 4.1, 8), flat('#3a3d4d')); pole.position.y = -0.9; lampG.add(pole);
  const shadeMat = flat('#ffd7a0', { side: THREE.DoubleSide });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.66, 0.78, 28, 1, true), shadeMat); shade.position.y = 1.4; lampG.add(shade);
  lampG.position.set(5.25, 0, 0.5); scene.add(lampG);
  const lampGlow = glowPlane(glow, 5.2, 5.2, '#ffb35c', 0.55); lampGlow.position.set(5.25, 1.2, 0.95); scene.add(lampGlow);
  const lampPool = glowPlane(glow, 7, 6, '#ffb35c', 0.3); lampPool.position.set(5.4, 0.6, -0.25); scene.add(lampPool);
  const lampFloor = glowPlane(glow, 5, 3, '#ffb35c', 0.18); lampFloor.rotation.x = -Math.PI / 2; lampFloor.position.set(5.25, -2.95, 1.2); scene.add(lampFloor);

  // the TV's light on the wall, the unit and the floor
  const spill = glowPlane(glow, 13, 8.5, '#6fd3ff', 0.4); spill.position.set(0, TVY, -0.24); scene.add(spill);
  const spillFloor = glowPlane(glow, 9, 4.8, '#6fd3ff', 0.3); spillFloor.rotation.x = -Math.PI / 2; spillFloor.position.set(0, -2.93, 2.6); scene.add(spillFloor);
  const spillTop = glowPlane(glow, 8, 0.7, '#6fd3ff', 0.35); spillTop.rotation.x = -Math.PI / 2; spillTop.position.set(0, -1.89, 0.8); scene.add(spillTop);

  // coffee table with a laptop (the install step), off to the left in front
  const laptop = new THREE.Group();
  laptop.add(box(2.7, 0.12, 1.2, lit('#2a1f26', '#46333c', '#191217'), 0, -0.33, 0));
  for (const [lx, lz] of [[-1.2, 0.45], [1.2, 0.45], [-1.2, -0.45], [1.2, -0.45]] as const) laptop.add(box(0.1, 0.34, 0.1, '#171018', lx, -0.56, lz));
  laptop.add(box(1.25, 0.05, 0.85, lit('#9aa0b0', '#b9bfce', '#6c7282'), 0.1, -0.245, 0.06));
  const term = canvasTex(640, 400, () => {});
  let termKey = -1;
  const paintTerm = (k: number) => {
    const key = Math.round(clamp(k) * 30);
    if (key === termKey) return;
    termKey = key;
    const c = term.ctx; c.fillStyle = '#0c0f16'; c.fillRect(0, 0, 640, 400);
    c.fillStyle = '#2a2f3d'; c.fillRect(0, 0, 640, 44);
    ['#ff6a55', '#ffd23f', '#4be38a'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(24 + i * 30, 22, 9, 0, TAU); c.fill(); });
    c.font = '34px "Plex-500"'; c.fillStyle = '#e8ecf5';
    const l1 = 'adb connect 192.168.1.50:5555', l2 = 'adb install -r FreeMyTV.apk';
    const n1 = Math.round(clamp(k / 0.35) * l1.length), n2 = Math.round(clamp((k - 0.4) / 0.35) * l2.length);
    c.fillText('$ ' + l1.slice(0, n1), 20, 108);
    if (k > 0.38) c.fillText('$ ' + l2.slice(0, n2), 20, 170);
    if (k > 0.85) { c.fillStyle = '#4be38a'; c.fillText('Success', 20, 232); }
    term.tex.needsUpdate = true;
  };
  paintTerm(0);
  const lid = new THREE.Group();
  lid.add(box(1.25, 0.8, 0.04, '#6c7282', 0, 0.4, 0));
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(1.17, 0.72), new THREE.MeshBasicMaterial({ map: term.tex, toneMapped: false })); lcd.position.set(0, 0.4, 0.025); lid.add(lcd);
  lid.position.set(0.1, -0.22, -0.36); lid.rotation.x = -0.22; laptop.add(lid);
  laptop.position.set(-2.7, -2.1, 3.2); laptop.rotation.y = 0.35;
  scene.add(laptop);

  // the sofa in the foreground, seen from behind
  const sofa = new THREE.Group();
  sofa.add(roundedBox(7.4, 1.3, 0.7, 0.45, '#141a33', 0, -2.3, 0));
  for (let i = 0; i < 3; i++) sofa.add(roundedBox(2.2, 0.62, 0.5, 0.3, '#1a2142', -2.35 + i * 2.35, -1.62, -0.05));
  sofa.add(roundedBox(0.8, 1.7, 0.9, 0.35, '#111630', -4.0, -2.2, -0.1));
  sofa.add(roundedBox(0.8, 1.7, 0.9, 0.35, '#111630', 4.0, -2.2, -0.1));
  const rim = glowPlane(glow, 7.6, 0.42, '#6fd3ff', 0.5); rim.position.set(0, -1.36, -0.42); sofa.add(rim);
  sofa.position.set(0.5, -0.05, 6.3); scene.add(sofa);

  const tint = new THREE.Color();
  return {
    scene, camera, screen, layer, laptop,
    setScreens(main, alt) { screenMat.map = main; screenMat.needsUpdate = true; layerMat.map = alt; layerMat.needsUpdate = true; },
    light(col, k, lamp) {
      tint.set(col);
      (spill.material as THREE.MeshBasicMaterial).color.copy(tint); (spill.material as THREE.MeshBasicMaterial).opacity = 0.42 * k;
      (spillFloor.material as THREE.MeshBasicMaterial).color.copy(tint); (spillFloor.material as THREE.MeshBasicMaterial).opacity = 0.3 * k;
      (spillTop.material as THREE.MeshBasicMaterial).color.copy(tint); (spillTop.material as THREE.MeshBasicMaterial).opacity = 0.4 * k;
      (rim.material as THREE.MeshBasicMaterial).color.copy(tint); (rim.material as THREE.MeshBasicMaterial).opacity = 0.55 * k;
      (lampGlow.material as THREE.MeshBasicMaterial).opacity = 0.55 * lamp;
      (lampPool.material as THREE.MeshBasicMaterial).opacity = 0.3 * lamp;
      (lampFloor.material as THREE.MeshBasicMaterial).opacity = 0.18 * lamp;
      shadeMat.color.set('#ffd7a0').multiplyScalar(0.25 + 0.75 * lamp);
    },
    sky: paintSky,
    setLaptop: paintTerm,
    look({ x, y, z, d, yaw, pitch }) {
      glare.tex.offset.x = clamp(yaw * 0.9, -0.45, 0.45);
      camera.position.set(x + d * Math.sin(yaw) * Math.cos(pitch), y + d * Math.sin(pitch), z + d * Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld();
    },
    project(x, y, z = 0.03) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return [(v.x + 1) * 960, (1 - v.y) * 540];
    },
  };
}
