// The 3D pneumatic post office of the DSH Go Short, built vertically: a teal-enamel tiled wall, the computer's counter (top), the
// phone's cradle on the couch (bottom), the glass tube between them, two capsules and a tube manifold for the sorting-office beat.
import * as THREE from 'three';
import { hash, lerp } from '@engine/util';
import { font, F } from '@engine/type';
import { makeEnv, materials, makeTube, makeCapsule, onCurve, makeMonitor, makePhone, makeCradle, slab, glow, lights, V, type Mats, type Tube } from './tubes';

export const FOV = 28;
const TAN = Math.tan((FOV * Math.PI) / 360);
/** camera distance at which one world unit at the target is `ppu` logical px */
export const distFor = (ppu: number) => 1920 / ppu / (2 * TAN);

export interface Pose { x: number; y: number; z: number; d: number; yaw: number; pitch: number; roll?: number }
export const mixPose = (a: Pose, b: Pose, k: number): Pose => ({
  x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), d: lerp(a.d, b.d, k), yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k), roll: lerp(a.roll ?? 0, b.roll ?? 0, k),
});

export const PHONE_Y = -10;
const COUNTER_A = -3.02;
const COUNTER_B = -13.0;
export const C_X = -40;

const PATH = [
  V(2.45, -2.42, 0.95), V(2.45, -3.25, 0.95), V(2.42, -3.95, 0.95), V(1.65, -4.75, 1.0), V(0.2, -5.15, 1.05),
  V(-1.45, -5.45, 1.0), V(-1.95, -6.15, 0.85), V(-1.3, -6.75, 0.65), V(-0.35, -6.82, 0.45), V(0.0, -7.05, 0.34), V(0.0, -7.32, 0.3),
];

/** Glossy teal subway tiles with cream trim, painted once. Covers world x0..x1, y1..y0 (top y0). */
function tileWall(x0: number, x1: number, y0: number, y1: number, ppu: number, seed: number, pools: [number, number, number, number][], bands: number[]) {
  const c = document.createElement('canvas');
  c.width = Math.round((x1 - x0) * ppu); c.height = Math.round((y0 - y1) * ppu);
  const g = c.getContext('2d')!;
  g.fillStyle = '#082628'; g.fillRect(0, 0, c.width, c.height);
  const tw = 1.42 * ppu, th = 0.71 * ppu, gap = 0.034 * ppu, r = 0.055 * ppu;
  for (let row = 0; row * th < c.height; row++) {
    const off = row % 2 ? -tw / 2 : 0;
    for (let col = 0; col * tw + off < c.width; col++) {
      const x = col * tw + off + gap / 2, y = row * th + gap / 2, w = tw - gap, h = th - gap;
      const k = hash(row, col, seed), l = 0.9 + 0.2 * k;
      const gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, `rgb(${24 * l},${108 * l},${104 * l})`);
      gr.addColorStop(0.55, `rgb(${19 * l},${90 * l},${88 * l})`);
      gr.addColorStop(1, `rgb(${16 * l},${76 * l},${76 * l})`);
      g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = gr; g.fill();
      g.fillStyle = 'rgba(190,240,225,0.16)'; g.fillRect(x + r, y + 1.5, w - 2 * r, 2.5);
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x + r, y + h - 4, w - 2 * r, 3.5);
      if (k > 0.55) {
        // a soft diagonal sheen, the glaze catching the lamps
        const sx = x + w * (0.08 + 0.5 * hash(col, row, seed + 3));
        const s = g.createLinearGradient(sx, y, sx + w * 0.3, y + h);
        s.addColorStop(0, 'rgba(220,255,245,0)'); s.addColorStop(0.5, 'rgba(220,255,245,0.09)'); s.addColorStop(1, 'rgba(220,255,245,0)');
        g.fillStyle = s; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
      }
    }
  }
  const px = (wx: number) => (wx - x0) * ppu, py = (wy: number) => (y0 - wy) * ppu;
  for (const by of bands) {
    const y = py(by);
    g.fillStyle = '#E9DCBC'; g.fillRect(0, y - 0.16 * ppu, c.width, 0.32 * ppu);
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, y - 0.16 * ppu, c.width, 0.04 * ppu);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, y + 0.12 * ppu, c.width, 0.05 * ppu);
    g.fillStyle = '#E2644A'; g.fillRect(0, y - 0.03 * ppu, c.width, 0.07 * ppu);
  }
  g.globalCompositeOperation = 'lighter';
  for (const [wx, wy, wr, a] of pools) {
    const gr = g.createRadialGradient(px(wx), py(wy), 0, px(wx), py(wy), wr * ppu);
    gr.addColorStop(0, `rgba(255,196,128,${a})`); gr.addColorStop(0.55, `rgba(255,180,110,${a * 0.45})`); gr.addColorStop(1, 'rgba(255,170,100,0)');
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  }
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; // (no anisotropy: the wall faces the camera, and it costs a lot in software GL)
  return t;
}

/** A cream enamel sign with a coral arrow, hung on the wall. */
function sign(M: Mats, label: string, w: number, h: number, arrow: 'down' | 'none' = 'down') {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d')!;
  g.fillStyle = '#EFE3C4'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#17514F'; g.lineWidth = 12; g.strokeRect(14, 14, c.width - 28, c.height - 28);
  g.fillStyle = '#12403F'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const tx = arrow === 'down' ? c.width / 2 - 34 : c.width / 2;
  g.font = font(F.archivo(75, 900), Math.round(c.height * 0.46));
  g.fillText(label, tx, c.height / 2 + 4, c.width - (arrow === 'down' ? 150 : 70));
  if (arrow === 'down') {
    const ax = c.width - 70, ay = c.height / 2;
    g.fillStyle = '#E2553A';
    g.fillRect(ax - 9, ay - 38, 18, 40);
    g.beginPath(); g.moveTo(ax - 30, ay); g.lineTo(ax + 30, ay); g.lineTo(ax, ay + 38); g.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const group = new THREE.Group();
  group.add(new THREE.Mesh(slab(w + 0.12, h + 0.12, 0.1, 0.1), M.brass));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color('#D9D0BC') }));
  face.position.z = 0.056; group.add(face);
  for (const sx of [-w / 2 + 0.1, w / 2 - 0.1]) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), M.brassDull); rivet.position.set(sx, h / 2 - 0.1, 0.08); group.add(rivet);
  }
  return group;
}

/** A cream enamel counter with a brass front rail and two brackets; its top surface sits at y. */
function counter(M: Mats, y: number, w = 9) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(slab(w, 0.34, 2.3, 0.1), M.enamel); top.position.set(0, y - 0.17, 0); g.add(top);
  const under = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 2.1), M.fabric); under.position.set(0, y - 0.42, -0.05); g.add(under);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w, 14), M.brass); rail.rotation.z = Math.PI / 2; rail.position.set(0, y - 0.04, 1.18); g.add(rail);
  for (const x of [-3.0, 3.6]) {
    const br = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 18, Math.PI / 2), M.brass);
    br.position.set(x, y - 1.1, 0.5); br.rotation.y = -Math.PI / 2; g.add(br);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.62, 10), M.brass); post.position.set(x, y - 0.8, -0.12); g.add(post);
  }
  return g;
}

function pipeRun(M: Mats, x0: number, x1: number, y: number, z: number, r: number) {
  const g = new THREE.Group(), w = x1 - x0;
  const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 14), M.brassDull); p.rotation.z = Math.PI / 2; p.position.set((x0 + x1) / 2, y, z); g.add(p);
  for (let x = x0 + 1.3; x < x1; x += 3.4) {
    const clip = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.05, 6, 18), M.brass); clip.rotation.y = Math.PI / 2; clip.position.set(x, y, z); g.add(clip);
  }
  return g;
}

function gauge(M: Mats, x: number, y: number, z: number, needle: number) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.085, 12, 36), M.brass));
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.44, 36), M.enamel); face.position.z = -0.01; g.add(face);
  for (let i = 0; i < 9; i++) {
    const a = -2.1 + (i * 4.2) / 8;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.02), M.black); tick.position.set(Math.sin(a) * 0.33, Math.cos(a) * 0.33, 0.02); tick.rotation.z = -a; g.add(tick);
  }
  const n = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.02), M.ribbon); n.geometry.translate(0, 0.13, 0); n.position.z = 0.04; n.rotation.z = needle; n.name = 'needle'; g.add(n);
  g.position.set(x, y, z);
  return g;
}

/** A brass bell-mouth for the tube (opening along +y when dir = 1). */
function mouth(M: Mats, at: THREE.Vector3, dir: 1 | -1) {
  const pts = [new THREE.Vector2(0.45, 0), new THREE.Vector2(0.47, 0.18), new THREE.Vector2(0.54, 0.32), new THREE.Vector2(0.68, 0.42), new THREE.Vector2(0.72, 0.47), new THREE.Vector2(0.66, 0.5)];
  const g = new THREE.Group();
  const mat = M.brass.clone(); mat.side = THREE.DoubleSide;
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 40), mat));
  g.position.copy(at); if (dir < 0) g.rotation.x = Math.PI;
  return g;
}

export interface WorldState {
  t: number;
  /** question capsule: 0..1 down the tube (null = hidden); scale 0..1 pop */
  capQ: number | null;
  capQs: number;
  /** answer capsule going back up: 0..1 is the path parameter (1 = at the phone) */
  capOK: number | null;
  capOKs: number;
  /** beacon on the computer: colour and 0..1 brightness */
  beacon: string;
  glowAmt: number;
}

export class World {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1080 / 1920, 0.5, 220);
  M: Mats;
  tube: Tube;
  private capQ: THREE.Group;
  private capOK: THREE.Group;
  private dust: THREE.Points;
  private dustPos: Float32Array;
  private beaconMat: THREE.MeshStandardMaterial;
  private beaconGlow: THREE.Sprite;
  private needles: THREE.Object3D[] = [];
  private manifold: { curve: THREE.CatmullRomCurve3; cap: THREE.Group; speed: number; phase: number; dir: number }[] = [];

  constructor(renderer: THREE.WebGLRenderer, termTex: THREE.Texture, phoneTex: THREE.Texture) {
    const M = (this.M = materials(makeEnv(renderer), '#BFF5E4'));
    const S = this.scene;
    lights(S, '#FFE6C2', '#7FE0CF');

    const wallMat = (t: THREE.Texture) => new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(20, 32), wallMat(tileWall(-10, 10, 10, -22, 68, 7,
      [[0.6, 1.4, 6.5, 0.13], [-4.5, 5.5, 4, 0.06], [0.4, -10.2, 6, 0.12], [2.8, -6.2, 3.2, 0.05]], [-3.75, -13.85])));
    wall.position.set(0, -6, -2.45); S.add(wall);
    const wallC = new THREE.Mesh(new THREE.PlaneGeometry(18, 32), wallMat(tileWall(C_X - 9, C_X + 9, 10, -22, 56, 11, [[C_X, -4, 7, 0.1], [C_X + 2, -12, 5, 0.07]], [3.2, -13.2])));
    wallC.position.set(C_X, -6, -2.45); S.add(wallC);

    // --- the computer (top) ---
    S.add(counter(M, COUNTER_A));
    const mon = makeMonitor(termTex, M, 5.5, 4.23); S.add(mon);
    // the waiting beacon on the counter: coral while the agent is stuck, green once it may go on
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 14), M.brass); post.position.set(-2.62, COUNTER_A + 0.25, 0.9); S.add(post);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.1, 20), M.brassDull); base.position.set(-2.62, COUNTER_A + 0.05, 0.9); S.add(base);
    this.beaconMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#301008'), emissive: new THREE.Color('#FF6D4D'), emissiveIntensity: 1.2, envMap: M.env, roughness: 0.25 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), this.beaconMat); dome.position.set(-2.62, COUNTER_A + 0.52, 0.9); S.add(dome);
    const cage = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.03, 8, 24), M.brass); cage.rotation.x = Math.PI / 2; cage.position.set(-2.62, COUNTER_A + 0.52, 0.9); S.add(cage);
    this.beaconGlow = glow('#FF6D4D', 1.5, 0.5); this.beaconGlow.position.set(-2.62, COUNTER_A + 0.66, 1.1); S.add(this.beaconGlow);

    // --- the tube and the two mouths ---
    this.tube = makeTube(PATH, M, { r: 0.44, every: 1.55 }); S.add(this.tube.group);
    S.add(mouth(M, PATH[0]!.clone().add(V(0, -0.06, 0)), 1));
    S.add(mouth(M, PATH[PATH.length - 1]!.clone().add(V(0, 0.08, 0)), -1));
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.11, 10, 36), M.brass); collar.rotation.x = Math.PI / 2; collar.position.set(2.45, COUNTER_A - 0.02, 0.95); S.add(collar);
    this.capQ = makeCapsule(M, M.ribbon); this.capQ.scale.setScalar(1.12); S.add(this.capQ);
    this.capOK = makeCapsule(M, M.green); this.capOK.scale.setScalar(1.12); S.add(this.capOK);

    // --- wall furniture: pipes, gauges, signs (they streak past on the rides) ---
    for (const [x0, x1, y, z, r] of [[-10, 10, 5.1, -1.9, 0.15], [-10, 10, -4.45, -2.0, 0.2], [-10, 0.4, -4.86, -2.08, 0.09], [-10, 10, -8.35, -2.0, 0.11], [1.6, 10, -9.6, -2.0, 0.16], [-10, 10, -14.6, -1.9, 0.18]] as const) S.add(pipeRun(M, x0, x1, y, z, r));
    for (const [x, y, z, a] of [[-3.25, -4.45, -1.78, 0.7], [2.9, -8.35, -1.8, -0.4], [-3.05, -9.6, -1.8, 1.2], [3.4, -12.0, -1.85, -1.1]] as const) { const g = gauge(M, x, y, z, a); this.needles.push(g.getObjectByName('needle')!); S.add(g); }
    const s2 = sign(M, 'PNEUMATIC POST', 2.3, 0.52, 'none'); s2.position.set(2.45, -6.3, -1.1); s2.rotation.z = -0.03; S.add(s2);

    // --- the phone on the couch (bottom) ---
    S.add(counter(M, COUNTER_B));
    const cradle = makeCradle(M, 3.15); cradle.position.set(0, COUNTER_B, 0); S.add(cradle);
    const phone = makePhone(phoneTex, M, 2.55, 5.3); phone.position.set(0, PHONE_Y, 0); S.add(phone);
    const fabric = new THREE.MeshStandardMaterial({ color: new THREE.Color('#2F6A63'), roughness: 0.95, envMap: M.env, envMapIntensity: 0.22 });
    const coral = new THREE.MeshStandardMaterial({ color: new THREE.Color('#A4503A'), roughness: 0.95, envMap: M.env, envMapIntensity: 0.22 });
    const cush = (w: number, h: number, x: number, y: number, z: number, rz: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(slab(w, h, 0.95, 0.6, 0.32), mat); m.position.set(x, y, z); m.rotation.z = rz; S.add(m);
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), mat); button.position.set(x, y, z + 0.52); S.add(button);
    };
    cush(3.4, 3.1, -2.25, -11.35, -1.45, 0.1, fabric);
    cush(2.9, 2.6, 2.3, -11.75, -1.2, -0.16, coral);

    // --- lamps ---
    for (const [x, y, z, col, size, a] of [[-3.6, 3.0, -1.4, '#FFC27A', 3.4, 0.32], [3.7, -8.2, -1.3, '#FFC27A', 3.0, 0.3], [-3.4, -12.6, -0.9, '#9FF5DD', 2.2, 0.2]] as const) {
      const g = glow(col, size, a); g.position.set(x, y, z); S.add(g);
    }

    // --- the sorting office: a manifold of tubes with capsules flying through ---
    const xs = [-3.15, -1.9, -0.6, 0.72, 2.05, 3.25], zs = [-0.9, -0.2, -1.3, -0.5, -1.0, -0.1];
    xs.forEach((dx, i) => {
      const x = C_X + dx, z = zs[i]!, bend = (hash(i, 5) - 0.5) * 1.1;
      const pts = [V(x, 7, z), V(x, 1, z), V(x + bend, -3 - i * 0.4, z + 0.2), V(x, -8 - i * 0.3, z), V(x - bend * 0.5, -13, z), V(x, -19, z)];
      const tube = makeTube(pts, M, { r: 0.34, every: 3.1, rails: i % 2 === 0 });
      S.add(tube.group);
      const cap = makeCapsule(M, i % 3 === 1 ? M.green : M.ribbon); cap.scale.setScalar(0.85); S.add(cap);
      this.manifold.push({ curve: tube.curve, cap, speed: 0.08 + 0.06 * hash(i, 9), phase: hash(i, 3), dir: i % 2 ? -1 : 1 });
      const box = new THREE.Mesh(slab(1.0, 0.7, 0.9, 0.12), M.brass); box.position.set(x, -1.2 - 7 * hash(i, 12), z); S.add(box);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), i % 2 ? M.green : M.ribbon); lamp.position.set(x, box.position.y, z + 0.52); S.add(lamp);
    });

    // --- dust in the lamp light ---
    const n = 170;
    this.dustPos = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: new THREE.Color('#FFE2B8'), size: 0.04, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.dust.frustumCulled = false; this.dust.renderOrder = 9; S.add(this.dust);
  }

  /** point of the tube at u (0 = the computer's mouth, 1 = above the phone) */
  at(u: number) { return this.tube.curve.getPointAt(Math.min(1, Math.max(0, u))); }

  update(s: WorldState) {
    const t = s.t;
    this.capQ.visible = s.capQ !== null;
    if (s.capQ !== null) {
      onCurve(this.capQ, this.tube.curve, s.capQ);
      this.capQ.rotateX(t * 5.2);
      this.capQ.scale.setScalar(1.12 * s.capQs);
    }
    this.capOK.visible = s.capOK !== null;
    if (s.capOK !== null) {
      onCurve(this.capOK, this.tube.curve, s.capOK, -1);
      this.capOK.rotateX(-t * 5.2);
      this.capOK.scale.setScalar(s.capOKs);
    }
    this.beaconMat.emissive.set(s.beacon);
    this.beaconMat.emissiveIntensity = 0.35 + 1.5 * s.glowAmt;
    (this.beaconGlow.material as THREE.SpriteMaterial).color.set(s.beacon);
    (this.beaconGlow.material as THREE.SpriteMaterial).opacity = 0.15 + 0.55 * s.glowAmt;
    this.needles.forEach((n2, i) => { n2.rotation.z = (i % 2 ? -0.5 : 0.6) + 0.12 * Math.sin(t * 2.3 + i * 1.7) + 0.05 * Math.sin(t * 9 + i); });
    for (const m of this.manifold) {
      let u = (m.phase + t * m.speed * m.dir) % 1; if (u < 0) u += 1;
      onCurve(m.cap, m.curve, u, m.dir);
      m.cap.rotateX(t * 6 * m.dir);
    }
    for (let i = 0; i < this.dustPos.length / 3; i++) {
      this.dustPos[i * 3] = lerp(-6, 6, hash(i, 1)) + 0.35 * Math.sin(t * 0.5 + i);
      this.dustPos[i * 3 + 1] = -17 + ((hash(i, 2) * 23 + t * (0.12 + 0.18 * hash(i, 4))) % 23);
      this.dustPos[i * 3 + 2] = lerp(-1.6, 3.0, hash(i, 3)) + 0.25 * Math.cos(t * 0.4 + i * 2);
    }
    this.dust.geometry.attributes.position!.needsUpdate = true;
  }

  pose(p: Pose) {
    const cp = Math.cos(p.pitch), cam = this.camera;
    cam.position.set(p.x + p.d * Math.sin(p.yaw) * cp, p.y + p.d * Math.sin(p.pitch), p.z + p.d * Math.cos(p.yaw) * cp);
    cam.up.set(0, 1, 0);
    cam.lookAt(p.x, p.y, p.z);
    if (p.roll) cam.rotateZ(p.roll);
    cam.updateMatrixWorld();
  }

  /** screen position (logical px) of a world point, with the camera as last posed */
  project(v: THREE.Vector3): [number, number] {
    const p = v.clone().project(this.camera);
    return [((p.x + 1) / 2) * 1080, ((1 - p.y) / 2) * 1920];
  }
}
