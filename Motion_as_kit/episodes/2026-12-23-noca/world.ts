// NOCA video, the 3D world: a curved wall of eight lit monitors (the demo's eight VMs), their agents' cursors, floor reflections;
// a CAD part for the SolveSpace beat; a glass sandbox for the quote. Pure functions of the state passed in.
import * as THREE from 'three';
import { clamp, lerp, ease, hash, TAU } from '@engine/util';
import * as U from '@ep/ui';

export const SW = 3.2, SH = 1.8;
const R = 14, DTH = 0.3;
const FLOOR = -2.62;

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  draw(c);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  return t;
}

/** monitor order: top row sb-1..4, bottom row sb-5..8 */
export const MON = [
  { sb: 'sb-1', col: 0, row: 0, tint: '#6EF0C8' },
  { sb: 'sb-2', col: 1, row: 0, tint: '#6CA8FF' },
  { sb: 'sb-3', col: 2, row: 0, tint: '#A98BFF' },
  { sb: 'sb-4', col: 3, row: 0, tint: '#FFC15E' },
  { sb: 'sb-5', col: 0, row: 1, tint: '#6CA8FF' },
  { sb: 'sb-6', col: 1, row: 1, tint: '#FF6F61' },
  { sb: 'sb-7', col: 2, row: 1, tint: '#A98BFF' },
  { sb: 'sb-8', col: 3, row: 1, tint: '#6EF0C8' },
];

export function monPos(i: number) {
  const m = MON[i]!;
  const th = (m.col - 1.5) * DTH;
  const p = new THREE.Vector3(R * Math.sin(th), m.row === 0 ? 1.12 : -1.12, R * (1 - Math.cos(th)));
  const n = new THREE.Vector3(-Math.sin(th), 0, Math.cos(th));
  return { p, n, th };
}

/** the cursor's path on a screen: deterministic waypoints every `beat` seconds, eased; click when it arrives */
export function cursorAt(i: number, t: number) {
  const beat = 0.62 + 0.11 * (i % 3);
  const off = hash(i, 4, 1);
  const k = Math.floor(t / beat + off), f = t / beat + off - k;
  const pt = (n: number) => [0.12 + 0.74 * hash(i, n, 7), 0.16 + 0.68 * hash(i, n, 8)] as const;
  const a = pt(k - 1), b = pt(k);
  const e = ease.inOutCubic(clamp(f / 0.62));
  const u = lerp(a[0], b[0], e), v = lerp(a[1], b[1], e);
  const click = f > 0.64 ? (f - 0.64) * beat : -1;
  return { u, v, click };
}

export interface WallState {
  t: number;
  /** per monitor 0..1 power */
  power: number[];
  /** per monitor 0..1 'done' badge */
  done: number[];
  /** 0..1 dim of the whole wall */
  dim: number;
}

export class Wall {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 200);
  private screens: THREE.MeshBasicMaterial[] = [];
  private refl: THREE.MeshBasicMaterial[] = [];
  private glows: THREE.MeshBasicMaterial[] = [];
  private flashes: THREE.Mesh[] = [];
  private cursors: THREE.Group[] = [];
  private rings: THREE.Mesh[] = [];
  private badges: THREE.Mesh[] = [];
  private bezels: THREE.MeshBasicMaterial[] = [];

  constructor() {
    const draws = U.SCREENS;
    const arrow = canvasTex(128, 192, (c) => { c.translate(14, 14); U.cursorArrow(c, 0, 0, 2.4); });
    const glow = canvasTex(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(0.7, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    });
    const badge = canvasTex(512, 160, (c) => {
      U.box(c, 6, 6, 500, 148, 74, '#123327', U.MINT, 8);
      U.text(c, '✓ done', 256, 108, 92, U.BLACK, U.MINT, 'center');
    });
    for (let i = 0; i < 8; i++) {
      const { p, th } = monPos(i);
      const g = new THREE.Group(); g.position.copy(p); g.rotation.y = -th;
      this.scene.add(g);
      const glowM = new THREE.MeshBasicMaterial({ map: glow, color: new THREE.Color(MON[i]!.tint), transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.8), glowM); gl.position.z = -0.35; g.add(gl); this.glows.push(glowM);
      const bm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#171C2C') });
      const bz = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.14, SH + 0.14, 0.1), bm); bz.position.z = -0.056; g.add(bz); this.bezels.push(bm);
      const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(SW + 0.14, SH + 0.14, 0.1)), new THREE.LineBasicMaterial({ color: new THREE.Color('#39425E') })); rim.position.z = -0.056; g.add(rim);
      const tex = canvasTex(1280, 720, (c) => { c.scale(2, 2); draws[i]!(c); });
      const sm = new THREE.MeshBasicMaterial({ map: tex });
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), sm); g.add(scr); this.screens.push(sm);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      fl.position.z = 0.015; g.add(fl); this.flashes.push(fl);
      // cursor, its click ring and the done badge
      const cur = new THREE.Group();
      const cg = new THREE.PlaneGeometry(0.2, 0.3); cg.translate(0.1 - 0.022, -0.15 + 0.022, 0);
      cur.add(new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: arrow, transparent: true, depthWrite: false })));
      cur.position.z = 0.03; g.add(cur); this.cursors.push(cur);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.095, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF6F61'), transparent: true, opacity: 0, depthWrite: false }));
      ring.position.z = 0.025; g.add(ring); this.rings.push(ring);
      const bd = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.344), new THREE.MeshBasicMaterial({ map: badge, transparent: true, depthWrite: false }));
      bd.position.set(0.92, -0.62, 0.04); g.add(bd); this.badges.push(bd);
      // floor reflection (bottom row only)
      if (MON[i]!.row === 1) {
        const rm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.14, depthWrite: false });
        const rf = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), rm);
        rf.position.set(0, 2 * (FLOOR - p.y), 0); rf.scale.y = -1; rm.side = THREE.DoubleSide; g.add(rf); this.refl.push(rm);
      }
      // stand (bottom row only)
      if (MON[i]!.row === 1) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#22283A') })); stand.position.set(0, -SH / 2 - 0.26, -0.1); g.add(stand);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color('#2A3147') })); foot.position.set(0, -SH / 2 - 0.47, -0.06); g.add(foot);
      }
    }
    // floor grid
    const pts: number[] = [], cols: number[] = [];
    const base = new THREE.Color('#2B3452'), far = new THREE.Color('#0B0E18');
    for (let x = -24; x <= 24; x += 1.6) for (let z = -6; z < 26; z += 2) {
      pts.push(x, FLOOR - 0.01, z, x, FLOOR - 0.01, z + 2);
      for (const zz of [z, z + 2]) { const k = clamp(1 - (Math.hypot(x, zz - 4)) / 22); const col = far.clone().lerp(base, k); cols.push(col.r, col.g, col.b); }
    }
    for (let z = -6; z <= 26; z += 2) for (let x = -24; x < 24; x += 1.6) {
      pts.push(x, FLOOR - 0.01, z, x + 1.6, FLOOR - 0.01, z);
      for (const xx of [x, x + 1.6]) { const k = clamp(1 - (Math.hypot(xx, z - 4)) / 22); const col = far.clone().lerp(base, k); cols.push(col.r, col.g, col.b); }
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    gg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.scene.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ vertexColors: true })));
  }

  update(s: WallState) {
    const dimk = 1 - 0.82 * s.dim;
    for (let i = 0; i < 8; i++) {
      const p = clamp(s.power[i] ?? 0);
      const on = ease.outCubic(clamp(p * 1.4));
      this.screens[i]!.color.setScalar(Math.max(0.035, on) * dimk);
      this.glows[i]!.opacity = 0.22 * on * dimk;
      this.bezels[i]!.color.set('#171C2C').multiplyScalar(0.6 + 0.4 * on);
      const f = this.flashes[i]!;
      const fk = p > 0 && p < 1 ? 1 - p : 0;
      (f.material as THREE.MeshBasicMaterial).opacity = fk * 0.55 * dimk;
      f.scale.y = Math.max(0.01, ease.outExpo(clamp(p * 1.6)));
      const cur = cursorAt(i, s.t);
      const c = this.cursors[i]!;
      c.visible = on > 0.5 && s.dim < 0.95;
      ((c.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.max(0.4, dimk);
      c.position.set((cur.u - 0.5) * SW, (0.5 - cur.v) * SH, 0.03);
      const press = cur.click >= 0 && cur.click < 0.12 ? 1 : 0;
      c.scale.setScalar(1 - 0.16 * press);
      const ring = this.rings[i]!;
      ring.visible = c.visible && cur.click >= 0 && cur.click < 0.32;
      ring.position.set(c.position.x, c.position.y, 0.025);
      const rk = clamp(cur.click / 0.32);
      ring.scale.setScalar(0.5 + 2.4 * ease.outCubic(rk));
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - rk) * dimk;
      const d = clamp(s.done[i] ?? 0);
      const bd = this.badges[i]!;
      bd.visible = d > 0;
      bd.scale.setScalar(d > 0 ? Math.max(0.01, ease.outBack(Math.min(1, d))) : 0.01);
      (bd.material as THREE.MeshBasicMaterial).opacity = Math.max(0.55, dimk);
    }
    for (const r of this.refl) r.opacity = 0.13 * dimk;
  }

  /** place the camera; `from` and `to` are [pos, target] */
  look(pos: THREE.Vector3, target: THREE.Vector3, roll = 0) {
    this.camera.position.copy(pos);
    this.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
  }
}

/** The SolveSpace part: a block with a rounded end and a bore, a boss on top; `grow` 0..1 extrudes it from its sketch. */
export class Part {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 100);
  private g = new THREE.Group();
  private body: THREE.Mesh;
  private boss: THREE.Mesh;
  private edges: THREE.LineSegments[] = [];
  private sketch: THREE.Line;
  constructor() {
    const s = new THREE.Shape();
    s.moveTo(-1.7, -0.75); s.lineTo(0.9, -0.75); s.absarc(0.9, 0, 0.75, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-1.7, 0.75); s.closePath();
    const hole = new THREE.Path(); hole.absarc(0.95, 0, 0.34, 0, TAU, true); s.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false, curveSegments: 48 });
    const mat = new THREE.MeshLambertMaterial({ color: new THREE.Color('#9AA3B5') });
    this.body = new THREE.Mesh(geo, mat); this.g.add(this.body);
    const bs = new THREE.Shape();
    bs.moveTo(-1.7, -0.75); bs.lineTo(-0.7, -0.75); bs.lineTo(-0.7, 0.75); bs.lineTo(-1.7, 0.75); bs.closePath();
    const slot = new THREE.Path(); slot.moveTo(-1.45, -0.22); slot.lineTo(-0.95, -0.22); slot.lineTo(-0.95, 0.22); slot.lineTo(-1.45, 0.22); slot.closePath(); bs.holes.push(slot);
    this.boss = new THREE.Mesh(new THREE.ExtrudeGeometry(bs, { depth: 0.75, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color: new THREE.Color('#8C96AA') }));
    this.boss.position.z = 0.8; this.g.add(this.boss);
    for (const m of [this.body, this.boss]) {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), new THREE.LineBasicMaterial({ color: new THREE.Color('#EAF0FF') }));
      m.add(e); this.edges.push(e);
    }
    const outline = s.getPoints(48).map((p) => new THREE.Vector3(p.x, p.y, 0.82));
    outline.push(outline[0]!.clone());
    this.sketch = new THREE.Line(new THREE.BufferGeometry().setFromPoints(outline), new THREE.LineBasicMaterial({ color: new THREE.Color('#6EF0C8') }));
    this.g.add(this.sketch);
    this.g.rotation.x = -Math.PI / 2;
    const wrap = new THREE.Group(); wrap.add(this.g); this.scene.add(wrap);
    this.scene.add(new THREE.HemisphereLight(new THREE.Color('#DDE6FF'), new THREE.Color('#1A1630'), 1.5));
    const d = new THREE.DirectionalLight(new THREE.Color('#FFFFFF'), 2.0); d.position.set(3, 5, 4); this.scene.add(d);
    const d2 = new THREE.DirectionalLight(new THREE.Color('#FF8F7A'), 0.7); d2.position.set(-4, 1, -2); this.scene.add(d2);
    // a faint ground grid under the part
    const pts: number[] = [];
    for (let k = -5; k <= 5; k++) { pts.push(k * 0.6, -0.02, -3, k * 0.6, -0.02, 3); pts.push(-3, -0.02, k * 0.6, 3, -0.02, k * 0.6); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.scene.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: new THREE.Color('#1D2440') })));
  }
  /** grow 0..1: sketch, then the block, then the boss; `spin` radians; offsetX moves the part across the frame */
  update(grow: number, spin: number, offsetX: number) {
    const body = clamp(grow / 0.55), boss = clamp((grow - 0.55) / 0.45);
    this.sketch.visible = grow < 0.6;
    this.body.scale.z = Math.max(0.02, ease.inOutCubic(body));
    this.body.visible = body > 0;
    this.boss.visible = boss > 0;
    this.boss.scale.z = Math.max(0.02, ease.outBack(boss));
    this.boss.position.z = 0.8 * this.body.scale.z;
    const wrap = this.g.parent!;
    wrap.rotation.y = spin;
    this.camera.position.set(0 - offsetX, 4.6, 9.4);
    this.camera.lookAt(-offsetX, 0.95, 0);
  }
}

/** A glass box (the sandbox) that closes around a little cursor: lit edges, a floor glow and reflection, a slam when the lid lands,
 *  and ripples where the trapped pointer bumps the walls. */
export class Sandbox {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 100);
  private g = new THREE.Group();
  private lid = new THREE.Group();
  private ptr: THREE.Mesh;
  private slamRing: THREE.Mesh;
  private bumps: THREE.Mesh[] = [];

  constructor() {
    // glass: clear face-on, bright at grazing angles
    const faceM = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { col: { value: new THREE.Color('#6CA8FF') } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 col; varying vec3 vN; varying vec3 vV; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(col, 0.05 + 0.5 * f * f * f); }',
    });
    const body = new THREE.BoxGeometry(2.4, 1.7, 2.4);
    this.g.add(new THREE.Mesh(body, faceM));
    // edges as thin glowing rods (line widths are one pixel in WebGL), and their reflection in the floor
    const edgeM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#D6E6FF') });
    const reflM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#6CA8FF'), transparent: true, opacity: 0.16, depthWrite: false });
    const rod = (a: THREE.Vector3, b: THREE.Vector3, m: THREE.Material, r = 0.018) => {
      const d = b.clone().sub(a), mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m);
      mesh.position.copy(a).addScaledVector(d, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      return mesh;
    };
    const P = (x: number, y: number, z: number) => new THREE.Vector3(x * 1.2, y * 0.85, z * 1.2);
    const mirror = new THREE.Group(); mirror.scale.y = -1; mirror.position.y = -1.76;
    for (const [a, b] of [[[-1, -1, -1], [1, -1, -1]], [[-1, -1, 1], [1, -1, 1]], [[-1, 1, -1], [1, 1, -1]], [[-1, 1, 1], [1, 1, 1]], [[-1, -1, -1], [-1, 1, -1]], [[1, -1, -1], [1, 1, -1]], [[-1, -1, 1], [-1, 1, 1]], [[1, -1, 1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1]], [[1, -1, -1], [1, -1, 1]], [[-1, 1, -1], [-1, 1, 1]], [[1, 1, -1], [1, 1, 1]]] as [number[], number[]][]) {
      const p = P(a[0]!, a[1]!, a[2]!), q = P(b[0]!, b[1]!, b[2]!);
      this.g.add(rod(p, q, edgeM)); mirror.add(rod(p, q, reflM));
    }
    this.g.add(mirror);
    const floorTex = canvasTex(256, 256, (c) => {
      const gr = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(108,168,255,0.5)'); gr.addColorStop(0.45, 'rgba(108,168,255,0.16)'); gr.addColorStop(1, 'rgba(108,168,255,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.88; this.g.add(floor);
    const top = new THREE.BoxGeometry(2.55, 0.14, 2.55);
    this.lid.add(new THREE.Mesh(top, new THREE.MeshBasicMaterial({ color: new THREE.Color('#2A3A66'), transparent: true, opacity: 0.85 })));
    this.lid.add(new THREE.LineSegments(new THREE.EdgesGeometry(top), new THREE.LineBasicMaterial({ color: new THREE.Color('#FF6F61') })));
    const lidM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF6F61') });
    const corners = [[-1.275, -1.275], [1.275, -1.275], [1.275, 1.275], [-1.275, 1.275]] as const;
    corners.forEach(([x, z], j) => {
      const [nx, nz] = corners[(j + 1) % 4]!;
      this.lid.add(rod(new THREE.Vector3(x, 0.07, z), new THREE.Vector3(nx, 0.07, nz), lidM, 0.022));
    });
    this.g.add(this.lid);
    this.slamRing = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.58, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF6F61'), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    this.slamRing.rotation.x = -Math.PI / 2; this.slamRing.position.y = -0.86; this.g.add(this.slamRing);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFB3AA'), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.y = Math.PI / 2; this.g.add(m); this.bumps.push(m);
    }
    const arrow = canvasTex(128, 192, (c) => { c.translate(14, 14); U.cursorArrow(c, 0, 0, 2.4); });
    this.ptr = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.82), new THREE.MeshBasicMaterial({ map: arrow, transparent: true, depthWrite: false }));
    this.g.add(this.ptr);
    this.scene.add(this.g);
  }

  /** close 0..1 drops the lid; push 0..1 moves the camera in; slam is the age in seconds of the lid's first contact */
  update(t: number, close: number, push: number, slam: number, x: number, y: number) {
    this.g.rotation.y = 0.55 + 0.18 * Math.sin(t * 0.8);
    this.lid.position.y = 0.95 + 1.6 * (1 - U.outBounce(clamp(close)));
    const tri = (u: number) => 4 * Math.abs(u - Math.floor(u + 0.5)) - 1;
    const Tx = 1.3, py = (s: number) => 0.45 * tri(s / 1.7 + 0.3) - 0.04;
    this.ptr.position.set(0.95 * tri(t / Tx), py(t), 0.2);
    this.ptr.rotation.y = -this.g.rotation.y;
    // the last three wall hits (every half period, alternating sides), each a ring spreading on the glass
    const k0 = Math.floor(t / (Tx / 2));
    this.bumps.forEach((m, j) => {
      const k = k0 - j, at = k * (Tx / 2), age = t - at;
      const a = age < 0.5 ? 1 - age / 0.5 : 0;
      m.position.set(k % 2 === 0 ? -1.19 : 1.19, py(at), 0.2);
      m.scale.setScalar(1 + 3.2 * ease.outCubic(clamp(age / 0.5)));
      (m.material as THREE.MeshBasicMaterial).opacity = a * clamp(close * 3);
    });
    const s = slam >= 0 && slam < 0.6 ? slam / 0.6 : 1;
    this.slamRing.scale.setScalar(0.9 + 1.1 * ease.outCubic(s));
    (this.slamRing.material as THREE.MeshBasicMaterial).opacity = slam >= 0 ? 0.9 * (1 - s) : 0;
    const jolt = slam >= 0 && slam < 0.4 ? 0.07 * Math.sin(slam * 70) * Math.exp(-slam * 11) : 0;
    this.g.position.set(x + jolt, y - Math.abs(jolt) * 0.6, 0);
    const z = lerp(8.6, 7.6, -(Math.cos(Math.PI * clamp(push)) - 1) / 2);
    this.camera.position.set(0, 1.6, z);
    this.camera.lookAt(0, 0, 0);
  }
}
