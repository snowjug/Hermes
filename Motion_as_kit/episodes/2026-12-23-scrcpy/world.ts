// The desk: a sunlit wooden top, a wall with window light, a silver monitor, a phone on a stand, a USB cable that carries the
// video one way and the clicks back (through the air once it is wireless), a keyboard, a mouse, a mug, a plant and a wrapped box.
// Everything is a pure function of the state passed in. Lambert and unlit materials only (software WebGL), baked contact shadows.
import * as THREE from 'three';
import { F, font } from '@engine/type';
import { TAU, hash, clamp, lerp, ease } from '@engine/util';
import { drawPhone, drawDesktop, PHW, PHH, MW, MH, WIN_PHONE, type PhoneState, type DesktopState, type Win, fr, COBALT, TANG } from '@ep/screens';

export type V3 = [number, number, number];
const col = (h: string) => new THREE.Color(h);
const lamb = (h: string, map?: THREE.Texture) => new THREE.MeshLambertMaterial({ color: col(h), map: map ?? null });
const flat = (h: string, o: Partial<THREE.MeshBasicMaterialParameters> = {}) => new THREE.MeshBasicMaterial({ color: col(h), toneMapped: false, ...o });
function canvas(w: number, h: number) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }
function tex(cv: HTMLCanvasElement) { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function bake(w: number, h: number, fn: (c: CanvasRenderingContext2D) => void) { const cv = canvas(w, h); fn(cv.getContext('2d', { willReadFrequently: true })!); return cv; }

function roundShape(w: number, h: number, r: number) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** A slab with rounded corners in the XY plane, `d` thick along Z, centred. */
function slab(w: number, h: number, d: number, r: number, bevel = 0.03) {
  const g = new THREE.ExtrudeGeometry(roundShape(w - 2 * bevel, h - 2 * bevel, r), { depth: d - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  return g;
}
/** A flat box lying on the desk (rounded in plan). */
function pad(w: number, t: number, d: number, r: number, mat: THREE.Material) {
  const m = new THREE.Mesh(slab(w, d, t, r, Math.min(0.03, t / 4)), mat); m.rotation.x = -Math.PI / 2; m.position.y = t / 2; return m;
}

function woodTex() {
  return tex(bake(2048, 1024, (c) => {
    c.fillStyle = '#D6AE84'; c.fillRect(0, 0, 2048, 1024);
    for (let p = 0; p < 6; p++) { c.fillStyle = hash(p, 1, 5) > 0.5 ? 'rgba(255,236,208,0.18)' : 'rgba(146,92,50,0.12)'; c.fillRect(0, p * 172, 2048, 172); c.fillStyle = 'rgba(110,68,36,0.28)'; c.fillRect(0, p * 172, 2048, 3); }
    for (let i = 0; i < 620; i++) {
      const y = 1024 * hash(i, 2, 5), a = 0.05 + 0.14 * hash(i, 3, 5);
      c.strokeStyle = hash(i, 4, 5) > 0.55 ? `rgba(120,74,40,${a})` : `rgba(255,230,200,${a})`;
      c.lineWidth = 1 + 4 * hash(i, 5, 5) ** 2;
      c.beginPath(); const x0 = 2048 * hash(i, 6, 5) - 500, len = 300 + 900 * hash(i, 7, 5);
      c.moveTo(x0, y);
      for (let x = x0; x <= x0 + len; x += 60) c.lineTo(x, y + 6 * Math.sin(x * 0.006 + i) + 3 * Math.sin(x * 0.017 + i * 3));
      c.stroke();
    }
  }));
}
/** Two slanted window panes of sunlight (used on the wall and, faintly, on the desk). */
function panes(c: CanvasRenderingContext2D, fill: string, glow: string) {
  c.save(); c.transform(1, 0, -0.34, 1, 260, 0);
  for (const [x, w] of [[1180, 260], [1470, 260]] as const) {
    for (const [y, h] of [[150, 260], [440, 300]] as const) {
      c.shadowColor = glow; c.shadowBlur = 40; fr(c, x, y, w, h, 6, fill); c.shadowBlur = 0;
    }
  }
  c.restore();
}
function wallTex() {
  return tex(bake(2048, 1024, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 1024); g.addColorStop(0, '#E7DCCB'); g.addColorStop(1, '#F6EFE4');
    c.fillStyle = g; c.fillRect(0, 0, 2048, 1024);
    panes(c, 'rgba(255,250,232,0.95)', 'rgba(255,244,214,0.95)');
  }));
}
function goboTex() {
  return tex(bake(2048, 1024, (c) => { c.fillStyle = '#000000'; c.fillRect(0, 0, 2048, 1024); panes(c, '#FFF4DC', '#FFF4DC'); }));
}
function shadowTex() {
  return tex(bake(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 10, 128, 128, 126);
    g.addColorStop(0, 'rgba(60,34,14,0.58)'); g.addColorStop(0.55, 'rgba(60,34,14,0.3)'); g.addColorStop(1, 'rgba(60,34,14,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  }));
}
/** The photo that gets dragged over: a small polaroid of hills. */
function photoTex() {
  return tex(bake(256, 256, (c) => {
    fr(c, 0, 0, 256, 256, 30, '#FFFFFF');
    const g = c.createLinearGradient(0, 20, 0, 236); g.addColorStop(0, '#8FD3FF'); g.addColorStop(1, '#2F7BD8'); c.fillStyle = g; c.fillRect(20, 20, 216, 216);
    c.fillStyle = '#2E9E6B'; c.beginPath(); c.moveTo(20, 236); c.lineTo(110, 112); c.lineTo(182, 236); c.closePath(); c.fill();
    c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(186, 72, 30, 0, TAU); c.fill();
  }));
}

export interface WorldState {
  phone: PhoneState;
  desk: DesktopState;
  /** 0 = plugged in, 1 = unplugged (the plug moves away, the cable stays) */
  unplug: number;
  /** cable pulses: video frames toward the computer, clicks back to the phone (0..1 strength) */
  video: number;
  clicks: number;
  /** flying video frames on the high arc (the how-it-works beat) */
  stream: number;
  /** click and key chips travelling back on the low arc */
  back: number;
  /** pulses through the air once wireless (0..1) */
  air: number;
  /** the hook's copy of the screen flying into the window: 0..1, or -1 */
  hook: number;
  /** the photo diving from the window into the phone: 0..1, or -1 */
  drop: number;
  /** keyboard typing activity: seconds since typing began, or -1 */
  typing: number;
  /** mouse offset on the desk */
  mouse: [number, number];
  /** phone lifted a little (hits), plug wiggle */
  hop?: number;
  wiggle?: number;
}

const PHONE_POS = new THREE.Vector3(-3.3, 0, 0.55);
const PHONE_YAW = 0.3;
const bez = (a: THREE.Vector3, m: THREE.Vector3, b: THREE.Vector3, u: number) => a.clone().multiplyScalar((1 - u) ** 2).add(m.clone().multiplyScalar(2 * u * (1 - u))).add(b.clone().multiplyScalar(u * u));

/** a click (pointer) or key chip that travels back to the phone */
function chipTex(kind: 'cursor' | 'key') {
  return tex(bake(160, 160, (c) => {
    fr(c, 6, 6, 148, 148, 34, COBALT);
    if (kind === 'cursor') {
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(52, 30); c.lineTo(52, 122); c.lineTo(74, 101); c.lineTo(88, 132); c.lineTo(106, 124); c.lineTo(92, 95); c.lineTo(122, 95); c.closePath(); c.fill();
    } else {
      fr(c, 34, 34, 92, 92, 18, '#FFFFFF');
      c.fillStyle = COBALT; c.font = font(F.archivo(100, 900), 62); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A', 80, 83);
    }
  }));
}

export class World {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 200);
  phoneCv = canvas(PHW, PHH);
  private phoneCtx = this.phoneCv.getContext('2d', { willReadFrequently: true })!;
  private phoneTex = tex(this.phoneCv);
  private monCv = canvas(MW, MH);
  private monCtx = this.monCv.getContext('2d', { willReadFrequently: true })!;
  private monTex = tex(this.monCv);
  private phone = new THREE.Group();
  private mon = new THREE.Group();
  private cable: THREE.Mesh;
  private plug: THREE.Mesh;
  private curve!: THREE.CatmullRomCurve3;
  private cableKey = '';
  private vids: THREE.Mesh[] = [];
  private clks: THREE.Mesh[] = [];
  private airs: THREE.Mesh[] = [];
  private frames: THREE.Mesh[] = [];
  private chips: THREE.Mesh[] = [];
  private path: THREE.Mesh[] = [];
  private hookCopy: THREE.Mesh;
  private photo: THREE.Mesh;
  private gobo: THREE.Mesh;
  private keys!: THREE.InstancedMesh;
  private mouse = new THREE.Group();
  private phoneSig = '';
  private monSig = '';
  // the handheld camera view shown in the mirrored window (--video-source=camera)
  private view = new THREE.PerspectiveCamera(36, 544 / 640, 0.2, 80);
  private viewRT = new THREE.WebGLRenderTarget(544, 640, { type: THREE.HalfFloatType, samples: 2 });
  private viewMesh: THREE.Mesh;
  private viewOn = false;

  constructor() {
    const sc = this.scene;
    sc.add(new THREE.HemisphereLight(col('#FFFFFF'), col('#C39A72'), 1.5));
    const sun = new THREE.DirectionalLight(col('#FFF0D8'), 1.4); sun.position.set(-6, 9, 6); sc.add(sun);

    const desk = new THREE.Mesh(new THREE.PlaneGeometry(34, 17), lamb('#FFFFFF', woodTex())); desk.rotation.x = -Math.PI / 2; desk.position.set(0, 0, 4.0); sc.add(desk);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(36, 18), flat('#FFFFFF', { map: wallTex() })); wall.position.set(0, 7.5, -3.4); sc.add(wall);
    this.gobo = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.MeshBasicMaterial({ map: goboTex(), transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.gobo.rotation.x = -Math.PI / 2; this.gobo.position.set(1.0, 0.008, 1.8); sc.add(this.gobo);

    const sh = shadowTex();
    // the sun comes from the upper left front: shadows stretch to the right and back
    const shadow = (x: number, z: number, w: number, d: number, a = 1) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, d), new THREE.MeshBasicMaterial({ map: sh, transparent: true, opacity: a, depthWrite: false }));
      m.rotation.set(-Math.PI / 2, 0, 0.32); m.position.set(x + w * 0.2, 0.004, z - d * 0.16); sc.add(m); return m;
    };

    // ---- monitor
    const mon = this.mon; mon.position.set(1.15, 0, -1.05);
    mon.add(pad(2.5, 0.14, 1.35, 0.2, lamb('#C9CED6')));
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 0.16), lamb('#B9BEC8')); neck.position.set(0, 0.9, -0.25); mon.add(neck);
    const back = new THREE.Mesh(slab(6.66, 3.86, 0.2, 0.14), lamb('#3A3F4B')); back.position.set(0, 3.36, -0.06); mon.add(back);
    const chin = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.04, 0.02), flat('#8A93A3')); chin.position.set(0, 1.49, 0.05); mon.add(chin);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.6), flat('#FFFFFF', { map: this.monTex })); screen.position.set(0, 3.37, 0.05); mon.add(screen);
    sc.add(mon);
    shadow(1.15, -1.05, 4.4, 2.2, 0.85);
    this.viewMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat('#FFFFFF', { map: this.viewRT.texture }));
    this.viewMesh.visible = false; sc.add(this.viewMesh);

    // ---- phone on its stand
    const ph = this.phone; ph.position.copy(PHONE_POS); ph.rotation.y = PHONE_YAW;
    const base = pad(1.35, 0.16, 0.95, 0.16, lamb('#2E333D')); ph.add(base);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.14), lamb('#3A404C')); lip.position.set(0, 0.22, 0.24); ph.add(lip);
    const tilt = new THREE.Group(); tilt.position.set(0, 0.18, 0.12); tilt.rotation.x = -0.13; ph.add(tilt);
    const body = new THREE.Mesh(slab(1.54, 3.18, 0.17, 0.23), lamb('#14171D')); body.position.y = 1.59; tilt.add(body);
    const rim = new THREE.Mesh(new THREE.ShapeGeometry(roundShape(1.5, 3.14, 0.22), 10), flat('#2C313C')); rim.position.set(0, 1.59, 0.087); tilt.add(rim);
    const face = new THREE.Mesh(new THREE.ShapeGeometry(roundShape(1.46, 3.10, 0.2), 10), flat('#05060A')); face.position.set(0, 1.59, 0.09); tilt.add(face);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.40, 1.40 * PHH / PHW), flat('#FFFFFF', { map: this.phoneTex, transparent: true })); glass.position.set(0, 1.59, 0.093); tilt.add(glass);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.034, 16), flat('#05060A')); hole.position.set(0, 1.59 + (0.5 - 34 / PHH) * 1.40 * PHH / PHW, 0.096); tilt.add(hole);
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.08), lamb('#2E333D')); side.position.set(0.79, 2.2, 0); tilt.add(side);
    sc.add(ph);
    shadow(PHONE_POS.x, PHONE_POS.z, 2.0, 1.6, 0.9);

    // ---- cable, plug and pulses
    this.cable = new THREE.Mesh(new THREE.BufferGeometry(), lamb('#2E333D')); sc.add(this.cable);
    this.plug = new THREE.Mesh(slab(0.3, 0.22, 0.12, 0.05), lamb('#3A404C')); sc.add(this.plug);
    const pg = new THREE.SphereGeometry(0.085, 12, 8);
    for (let i = 0; i < 9; i++) { const v = new THREE.Mesh(pg, flat(TANG)); this.vids.push(v); sc.add(v); const k = new THREE.Mesh(pg, flat(COBALT)); this.clks.push(k); sc.add(k); }
    for (let i = 0; i < 20; i++) { const m = new THREE.Mesh(pg, flat(i < 12 ? TANG : COBALT, { transparent: true })); this.airs.push(m); sc.add(m); }
    this.setCable(0);

    // ---- how it works: three video frames on a dotted high arc, three click/key chips back on a dotted low one
    const fg = new THREE.PlaneGeometry(0.78, 0.78 * PHH / PHW);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(fg, flat('#FFFFFF', { map: this.phoneTex, transparent: true, side: THREE.DoubleSide, depthWrite: false })); sc.add(m); this.frames.push(m);
    }
    const kg = new THREE.PlaneGeometry(0.44, 0.44);
    for (const kind of ['cursor', 'key', 'cursor'] as const) {
      const m = new THREE.Mesh(kg, flat('#FFFFFF', { map: chipTex(kind), transparent: true, side: THREE.DoubleSide, depthWrite: false })); sc.add(m); this.chips.push(m);
    }
    const dg = new THREE.SphereGeometry(0.035, 8, 6);
    for (let i = 0; i < 48; i++) { const m = new THREE.Mesh(dg, flat(i < 24 ? TANG : COBALT, { transparent: true })); sc.add(m); this.path.push(m); }

    // ---- the hook's screen copy and the dropped photo
    this.hookCopy = new THREE.Mesh(new THREE.PlaneGeometry(1.40, 1.40 * PHH / PHW), flat('#FFFFFF', { map: this.phoneTex, transparent: true, side: THREE.DoubleSide }));
    this.hookCopy.visible = false; sc.add(this.hookCopy);
    this.photo = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), flat('#FFFFFF', { map: photoTex(), transparent: true, side: THREE.DoubleSide }));
    this.photo.visible = false; sc.add(this.photo);

    // ---- keyboard
    const kb = new THREE.Group(); kb.position.set(0.55, 0, 1.55);
    kb.add(pad(3.55, 0.12, 1.3, 0.12, lamb('#D9DDE5')));
    const ROW = 5, COL = 14;
    this.keys = new THREE.InstancedMesh(slab(0.205, 0.205, 0.08, 0.04, 0.012), lamb('#FBFCFE'), ROW * COL);
    sc.add(kb); kb.add(this.keys);
    this.setKeys(-1);
    shadow(0.55, 1.55, 4.1, 2.0, 0.6);

    // ---- mouse
    const body2 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), lamb('#E7EAF0')); body2.scale.set(0.9, 0.48, 1.35); body2.position.y = 0.15; this.mouse.add(body2);
    const wheel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.15), lamb('#8A93A3')); wheel.position.set(0, 0.31, -0.2); this.mouse.add(wheel);
    const msh = shadow(0, 0, 0.9, 1.35, 0.7); sc.remove(msh); msh.position.set(0.12, 0.004, -0.06); this.mouse.add(msh);
    sc.add(this.mouse);

    // ---- mug, plant, a wrapped box
    const mug = new THREE.Group(); mug.position.set(4.9, 0, 0.85);
    const mb = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.37, 0.9, 32), lamb('#F4EFE6')); mb.position.y = 0.45; mug.add(mb);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.38, 28), lamb('#4A2A16')); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.902; mug.add(coffee);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 10, 24, Math.PI * 1.25), lamb('#F4EFE6')); handle.position.set(0.42, 0.48, 0); handle.rotation.z = -Math.PI * 0.62; mug.add(handle);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.405, 0.395, 0.2, 32, 1, true), lamb(COBALT)); band.position.y = 0.46; mug.add(band);
    sc.add(mug); shadow(4.9, 0.85, 1.3, 1.3, 0.8);
    const plant = new THREE.Group(); plant.position.set(-5.7, 0, -1.6);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.85, 24), lamb('#C4673F')); pot.position.y = 0.43; plant.add(pot);
    const leafG = new THREE.SphereGeometry(0.3, 10, 8); leafG.scale(1, 0.16, 0.55);
    const greens = ['#3F7A48', '#5C9A4A', '#2F6038', '#78AE55'];
    for (let i = 0; i < 54; i++) {
      const leaf = new THREE.Mesh(leafG, lamb(greens[i % 4]!));
      const a = TAU * hash(i, 41, 1), r = 0.18 + 0.62 * hash(i, 41, 2), h = 0.95 + 1.5 * hash(i, 41, 3);
      leaf.position.set(Math.cos(a) * r, h, Math.sin(a) * r * 0.75);
      leaf.rotation.set((hash(i, 41, 4) - 0.5) * 1.2, -a, 0.35 + (hash(i, 41, 5) - 0.3) * 1.3);
      plant.add(leaf);
    }
    sc.add(plant); shadow(-5.7, -1.6, 1.7, 1.6, 0.8);
    const gift = new THREE.Group(); gift.position.set(5.6, 0, -1.55); gift.rotation.y = -0.35;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 1.05), lamb('#1F6BFF')); box.position.y = 0.475; gift.add(box);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.25, 1.17), lamb('#2F78FF')); lid.position.y = 1.02; gift.add(lid);
    for (const [w, d] of [[0.21, 1.19], [1.54, 0.21]] as const) { const rib = new THREE.Mesh(new THREE.BoxGeometry(w, 1.18, d), lamb(TANG)); rib.position.y = 0.57; gift.add(rib); }
    for (const s of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.066, 8, 20), lamb(TANG)); loop.position.set(0.19 * s, 1.3, 0); loop.rotation.set(Math.PI / 2.4, s * 0.5, 0); gift.add(loop); }
    sc.add(gift); shadow(5.6, -1.55, 2.2, 2.0, 0.85);
  }

  private setKeys(t: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), one = new THREE.Vector3(1, 1, 1);
    let i = 0;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) {
      // one key dips every 85 ms while typing: a pseudo-random walk over the middle rows
      let dip = 0;
      if (t >= 0) {
        const step = Math.floor(t / 0.085);
        const kr = 1 + Math.floor(hash(step, 3, 1) * 3), kc = 1 + Math.floor(hash(step, 4, 1) * 11);
        if (kr === r && kc === c) dip = 0.045 * Math.sin(Math.PI * clamp((t - step * 0.085) / 0.085));
      }
      const x = -1.52 + c * 0.234, z = -0.47 + r * 0.232;
      const sx = r === 4 && c >= 4 && c <= 9 ? (c === 4 ? 6 * 0.234 / 0.205 : 0.001) : 1;
      m.compose(new THREE.Vector3(r === 4 && c === 4 ? x + 2.5 * 0.234 : x, 0.15 - dip, z), q, one.set(sx, 1, 1));
      this.keys.setMatrixAt(i++, m);
    }
    this.keys.instanceMatrix.needsUpdate = true;
  }

  private setCable(unplug: number, wiggle = 0) {
    const key = `${Math.round(unplug * 200)}:${Math.round(wiggle * 300)}`;
    if (key === this.cableKey) return;
    this.cableKey = key;
    const u = clamp(unplug);
    const port = new THREE.Vector3(PHONE_POS.x + 0.02, 0.2, PHONE_POS.z + 0.52);
    const away = new THREE.Vector3(PHONE_POS.x + 0.9, 0.07, PHONE_POS.z + 1.75);
    const a = port.clone().lerp(away, ease.inOutCubic(u));
    a.y += 0.25 * Math.sin(Math.PI * u) + Math.abs(wiggle) * 0.14;
    a.x += wiggle * 0.12;
    const pts = [a, new THREE.Vector3(a.x + 0.25, 0.06, a.z + 0.55), new THREE.Vector3(-1.95, 0.055, 2.1), new THREE.Vector3(-1.55, 0.055, 0.5), new THREE.Vector3(-0.55, 0.055, -0.55), new THREE.Vector3(0.45, 0.07, -1.35)];
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.cable.geometry.dispose();
    this.cable.geometry = new THREE.TubeGeometry(this.curve, 120, 0.05, 8, false);
    this.plug.position.copy(a); this.plug.rotation.set(0, PHONE_YAW + 0.4 * u, wiggle * 0.4);
  }

  /** draw both screens for this state (the desktop mirrors the phone canvas, so it is redrawn whenever the phone changes) */
  private screens(st: WorldState, t: number) {
    const live = st.phone.k === 'chat' || st.phone.k === 'video';
    const ps = JSON.stringify(st.phone) + (live ? t.toFixed(3) : '');
    if (ps !== this.phoneSig) { this.phoneSig = ps; drawPhone(this.phoneCtx, st.phone, t); this.phoneTex.needsUpdate = true; }
    const animated = st.desk.term || st.desk.wifi || st.desk.vd;
    const ms = ps + JSON.stringify(st.desk) + (animated ? t.toFixed(3) : '');
    if (ms !== this.monSig) { this.monSig = ms; drawDesktop(this.monCtx, st.desk, this.phoneCv, t); this.monTex.needsUpdate = true; }
  }

  /** world point on the phone's screen (u, v in 0..1 from its top left) */
  phonePoint(u: number, v: number, lift = 0): THREE.Vector3 {
    const x = (u - 0.5) * 1.40, y = 1.59 + (0.5 - v) * 1.40 * PHH / PHW;
    const local = new THREE.Vector3(x, y, 0.1 + lift).applyEuler(new THREE.Euler(-0.13, 0, 0)).add(new THREE.Vector3(0, 0.18, 0.12));
    return local.applyEuler(new THREE.Euler(0, PHONE_YAW, 0)).add(PHONE_POS);
  }
  /** world point of a monitor canvas pixel */
  monPoint(x: number, y: number, lift = 0.06): THREE.Vector3 {
    return new THREE.Vector3(1.15 + (x / MW - 0.5) * 6.4, 3.37 + (0.5 - y / MH) * 3.6, -1.05 + 0.05 + lift);
  }
  private winCentre(w: Win | undefined, lift = 0.15) {
    return this.monPoint((w?.x ?? 990) + (w?.w ?? 374) / 2, (w?.y ?? 70) + (w?.h ?? 810) / 2, lift);
  }
  /** a point on the how-it-works arcs: out (high, phone to window) or back (low, window to phone) */
  arc(w: Win | undefined, out: boolean, u: number): THREE.Vector3 {
    const from = this.phonePoint(0.5, 0.45, 0.3), to = this.winCentre(w);
    const mid = (from.x + to.x) / 2;
    return out ? bez(from, new THREE.Vector3(mid - 0.4, 5.6, 2.2), to, u) : bez(to, new THREE.Vector3(mid, 1.1, 3.0), from, u);
  }

  /** the handheld view of the mug, rendered into the window's content while --video-source=camera */
  renderView(r: THREE.WebGLRenderer, t: number) {
    if (!this.viewOn) return;
    const sx = 0.05 * Math.sin(t * 2.1) + 0.02 * Math.sin(t * 5.3), sy = 0.03 * Math.sin(t * 1.7 + 1);
    this.view.position.set(3.85 + sx, 1.8 + sy, 3.45);
    this.view.lookAt(5.25 + sx * 0.6, 0.68, -0.1);
    this.view.updateMatrixWorld(true);
    // the monitor shows this very view: keep it (and its mirror) out of the shot
    this.viewMesh.visible = false; this.mon.visible = false;
    r.setRenderTarget(this.viewRT);
    r.clear();
    r.render(this.scene, this.view);
    this.viewMesh.visible = true; this.mon.visible = true;
  }

  apply(st: WorldState, t: number, ts = t) {
    this.screens(st, ts);
    this.setCable(st.unplug, st.wiggle ?? 0);
    this.phone.position.y = st.hop ?? 0;
    this.gobo.position.x = 1.0 + 0.35 * Math.sin(t * 0.13);
    // camera view in the window
    const m = st.desk.mirror;
    this.viewOn = !!m?.camera;
    this.viewMesh.visible = this.viewOn;
    if (this.viewOn && m) {
      const x = m.win.x + 8, y = m.win.y + 52, w = m.win.w - 16, h = m.win.h - 60;
      this.viewMesh.position.copy(this.monPoint(x + w / 2, y + h / 2, 0.004));
      this.viewMesh.scale.set((w / MW) * 6.4, (h / MH) * 3.6, 1);
    }
    // cable pulses
    for (let i = 0; i < 9; i++) {
      const v = this.vids[i]!, k = this.clks[i]!;
      v.visible = st.video > 0.01 && st.unplug < 0.05; k.visible = st.clicks > 0.01 && st.unplug < 0.05;
      const uv = (t * 0.55 + i / 9) % 1, uk = 1 - ((t * 0.42 + i / 9 + 0.055) % 1);
      v.position.copy(this.curve.getPointAt(uv)).y += 0.05; k.position.copy(this.curve.getPointAt(uk)).y += 0.05;
      v.scale.setScalar(st.video * (i % 3 === 0 ? 1.25 : 0.8)); k.scale.setScalar(st.clicks * (i % 3 === 0 ? 1.1 : 0.65));
    }
    // wireless: the same two flows, through the air (a low apex keeps them off the top edge)
    const a0 = this.phonePoint(0.5, -0.03, 0.15), a1 = this.monPoint((m?.win.x ?? 990) + (m?.win.w ?? 374) / 2, (m?.win.y ?? 70) - 10, 0.2);
    const hi = new THREE.Vector3((a0.x + a1.x) / 2, 5.6, 1.0), lo = new THREE.Vector3((a0.x + a1.x) / 2, 4.6, 1.6);
    this.airs.forEach((s, i) => {
      const fwd = i < 12, u = fwd ? (t * 0.42 + i / 12) % 1 : 1 - ((t * 0.34 + (i - 12) / 8) % 1);
      s.visible = st.air > 0.01;
      s.position.copy(bez(a0, fwd ? hi : lo, a1, u));
      s.scale.setScalar(st.air * (fwd ? (i % 3 === 0 ? 1.0 : 0.65) : 0.6));
      (s.material as THREE.MeshBasicMaterial).opacity = st.air * clamp(Math.min(u, 1 - u) * 7);
    });
    // how it works: video frames go out on the high arc, clicks and keys come back on the low one
    this.path.forEach((d, i) => {
      const out = i < 24, u = ((i % 24) + 0.5) / 24, a = out ? st.stream : st.back;
      d.visible = a > 0.01 && u > 0.08 && u < 0.92;
      d.position.copy(this.arc(m?.win, out, u));
      (d.material as THREE.MeshBasicMaterial).opacity = 0.6 * a;
    });
    this.frames.forEach((fm, i) => {
      const u = (t * 0.4 + i / 3) % 1;
      fm.visible = st.stream > 0.01;
      fm.position.copy(this.arc(m?.win, true, ease.inOutQuad(u)));
      fm.rotation.set(0, lerp(PHONE_YAW, 0, u), 0);
      fm.scale.setScalar(st.stream * (0.6 + 0.4 * Math.sin(Math.PI * u)));
      (fm.material as THREE.MeshBasicMaterial).opacity = st.stream * clamp(Math.min(u, 1 - u) * 6);
    });
    this.chips.forEach((mm, i) => {
      const u = (t * 0.4 + i / 3) % 1;
      mm.visible = st.back > 0.01;
      mm.position.copy(this.arc(m?.win, false, ease.inOutQuad(u)));
      mm.scale.setScalar(st.back * (0.8 + 0.3 * Math.sin(Math.PI * u)));
      (mm.material as THREE.MeshBasicMaterial).opacity = st.back * clamp(Math.min(u, 1 - u) * 6);
    });
    // the hook: a copy of the screen flies from the phone into the window
    this.hookCopy.visible = st.hook >= 0 && st.hook < 1;
    if (this.hookCopy.visible) {
      // it lands exactly on the window's picture (below the title bar), at its size, so the hand-off cannot snap
      const win = m?.win ?? WIN_PHONE;
      const u = ease.inOutCubic(clamp(st.hook)), h0 = this.phonePoint(0.5, 0.5, 0.08), h1 = this.monPoint(win.x + win.w / 2, win.y + 52 + (win.h - 60) / 2, 0.02);
      const apex = new THREE.Vector3((h0.x + h1.x) / 2, Math.max(h0.y, h1.y) + 1.4, 1.9);
      this.hookCopy.position.copy(bez(h0, apex, h1, u));
      this.hookCopy.rotation.set(lerp(-0.13, 0, u), lerp(PHONE_YAW, 0, u) - 0.5 * Math.sin(u * Math.PI), 0.14 * Math.sin(u * Math.PI));
      this.hookCopy.scale.set(lerp(1, (((win.w - 16) / MW) * 6.4) / 1.40, u), lerp(1, (((win.h - 60) / MH) * 3.6) / ((1.40 * PHH) / PHW), u), 1);
    }
    // drag and drop: the photo dives from the window into the phone
    this.photo.visible = st.drop >= 0 && st.drop < 1;
    if (this.photo.visible) {
      const u = ease.inOutQuad(clamp(st.drop)), p0 = this.winCentre(m?.win, 0.2), p1 = this.phonePoint(0.5, 0.25, 0.05);
      const apex = new THREE.Vector3((p0.x + p1.x) / 2, Math.max(p0.y, p1.y) + 1.5, 2.4);
      this.photo.position.copy(bez(p0, apex, p1, u));
      this.photo.rotation.set(0, lerp(0, PHONE_YAW, u), Math.PI * 0.06 * Math.sin(u * Math.PI));
      this.photo.scale.setScalar(lerp(1.0, 0.45, u));
    }
    this.setKeys(st.typing);
    this.mouse.position.set(3.0 + st.mouse[0], 0, 1.6 + st.mouse[1]);
  }

  /** world point to logical screen px (for overlays) */
  proj(p: THREE.Vector3 | V3, W = 1920, H = 1080) {
    const v = (p instanceof THREE.Vector3 ? p.clone() : new THREE.Vector3(...p)).project(this.cam);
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
