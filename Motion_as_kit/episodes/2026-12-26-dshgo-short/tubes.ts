// The pneumatic-tube office of the DSH Go pair: brass, walnut, glass tubes and paper capsules (core three only).
import * as THREE from 'three';
import { clamp, hash, lerp } from '@engine/util';
import { HEX } from '@engine/palette';

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const col = (hex: string) => new THREE.Color(hex);

/** A warm studio for the brass reflections (softboxes on a dark teal tube station). */
export function makeEnv(renderer: THREE.WebGLRenderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.background = col('#0A2427');
  const box = (w: number, h: number, x: number, y: number, z: number, c: string, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  box(5, 3, -5, 5, 4, '#FFE2B0', 6);
  box(2.4, 6, 7, 2, 3, '#FFC07A', 2.6);
  box(9, 1.0, 0, 7, -1, '#FFF3DC', 3.2);
  box(12, 2, 0, -6, 3, '#2E6663', 1);
  box(2, 5, -7, 0, -3, '#86B8C4', 1.1);
  box(1.2, 1.2, 3, 2, 7, '#FFFFFF', 3);
  const rt = pm.fromScene(s, 0.035);
  pm.dispose();
  return rt.texture;
}

/** Walnut panelling: planks, grain and a few knots, deterministic. */
export function woodTexture(seed = 1, planks = 6, base = [58, 36, 22]) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d')!;
  const pw = 1024 / planks;
  for (let p = 0; p < planks; p++) {
    const k = 0.82 + 0.36 * hash(p, seed);
    g.fillStyle = `rgb(${base[0]! * k},${base[1]! * k},${base[2]! * k})`;
    g.fillRect(p * pw, 0, pw, 1024);
    for (let i = 0; i < 70; i++) {
      const x = p * pw + hash(p, i, seed) * pw, amp = 2 + 10 * hash(i, p, 3), ph = hash(i, 7, p) * 6.28;
      const a = 0.05 + 0.16 * hash(i, 9, p + seed);
      g.strokeStyle = hash(i, 11, p) < 0.5 ? `rgba(20,10,4,${a})` : `rgba(160,104,60,${a * 0.6})`;
      g.lineWidth = 0.8 + 2.2 * hash(i, 13, p);
      g.beginPath();
      for (let y = 0; y <= 1024; y += 32) g.lineTo(x + Math.sin(y * 0.008 + ph) * amp, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(8,4,2,0.75)'; g.fillRect(p * pw - 2, 0, 4, 1024);
    g.fillStyle = 'rgba(190,130,80,0.16)'; g.fillRect(p * pw + 2, 0, 2, 1024);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const GLASS_VS = `varying vec3 vN; varying vec3 vV;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const GLASS_FS = `uniform vec3 tint; uniform float base; uniform float rim; uniform vec3 hl; varying vec3 vN; varying vec3 vV;
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 v = normalize(vV);
  float f = pow(1.0 - abs(dot(n, v)), 2.0);
  float s = pow(max(dot(reflect(-v, n), hl), 0.0), 48.0) + 0.35 * pow(max(dot(reflect(-v, n), vec3(0.55, 0.3, 0.78)), 0.0), 90.0);
  vec3 c = tint * (0.25 + 0.75 * f) + vec3(1.0, 0.93, 0.82) * s * 1.8;
  float a = clamp(base + rim * f + s, 0.0, 0.92);
  gl_FragColor = vec4(c, a);
}`;

export function glass(tint = '#FFD9A0', base = 0.05, rim = 0.62) {
  return new THREE.ShaderMaterial({
    vertexShader: GLASS_VS, fragmentShader: GLASS_FS, transparent: true, depthWrite: false,
    uniforms: { tint: { value: col(tint) }, base: { value: base }, rim: { value: rim }, hl: { value: V(-0.45, 0.75, 0.48).normalize() } },
  });
}

export function materials(env: THREE.Texture, tint = '#FFD9A0') {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ envMap: env, ...o });
  return {
    env,
    brass: std({ color: col('#E0A45A'), metalness: 1, roughness: 0.28, envMapIntensity: 1.15 }),
    brassDull: std({ color: col('#9C6C38'), metalness: 0.95, roughness: 0.48, envMapIntensity: 0.9 }),
    steel: std({ color: col('#B9AE9E'), metalness: 0.9, roughness: 0.35 }),
    black: std({ color: col('#17120F'), metalness: 0.35, roughness: 0.32, envMapIntensity: 0.8 }),
    rubber: std({ color: col('#231A14'), metalness: 0, roughness: 0.75, envMapIntensity: 0.3 }),
    paper: std({ color: col('#F2E3C4'), metalness: 0, roughness: 0.85, envMapIntensity: 0.55 }),
    ribbon: std({ color: col(HEX.ember), metalness: 0.1, roughness: 0.5, envMapIntensity: 0.6 }),
    green: std({ color: col(HEX.acid), metalness: 0.1, roughness: 0.45, emissive: col(HEX.acid), emissiveIntensity: 0.15 }),
    fabric: std({ color: col('#2E4A47'), metalness: 0, roughness: 0.95, envMapIntensity: 0.25 }),
    enamel: std({ color: col('#EFE2C8'), metalness: 0.05, roughness: 0.3, envMapIntensity: 0.7 }),
    glass: glass(tint),
    capsule: glass('#FFF0D0', 0.1, 0.75),
  };
}
export type Mats = ReturnType<typeof materials>;

export function roundedShape(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** A box with rounded corners in the xy plane, centred, depth d. */
export function slab(w: number, h: number, d: number, r: number, bevel = 0.04) {
  const g = new THREE.ExtrudeGeometry(roundedShape(w - 2 * bevel, h - 2 * bevel, Math.max(0.01, r - bevel)), { depth: d - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 12 });
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  return g;
}

export interface Tube { group: THREE.Group; curve: THREE.CatmullRomCurve3; len: number }
/** A glass tube on a spline with brass collars and two thin brass rails. */
export function makeTube(points: THREE.Vector3[], M: Mats, o: { r?: number; every?: number; rails?: boolean } = {}): Tube {
  const r = o.r ?? 0.42, every = o.every ?? 2.4;
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const len = curve.getLength();
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.ceil(len * 12), r, 22, false), M.glass);
  body.renderOrder = 5;
  g.add(body);
  const n = Math.max(1, Math.round(len / every));
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = curve.getPointAt(u), tan = curve.getTangentAt(u).normalize();
    const end = i === 0 || i === n;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + (end ? 0.09 : 0.015), end ? 0.14 : 0.065, 10, 32), M.brass);
    ring.position.copy(p); ring.quaternion.setFromUnitVectors(V(0, 0, 1), tan); g.add(ring);
    if (end) {
      const lip = new THREE.Mesh(new THREE.TorusGeometry(r + 0.2, 0.05, 8, 32), M.brassDull);
      lip.position.copy(p); lip.quaternion.copy(ring.quaternion); g.add(lip);
    }
  }
  if (o.rails !== false) {
    for (const side of [1, -1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 80; i++) {
        const u = i / 80, p = curve.getPointAt(u), t = curve.getTangentAt(u).normalize();
        const up = V(0, 1, 0), nx = up.clone().sub(t.clone().multiplyScalar(up.dot(t))).normalize();
        pts.push(p.clone().add(nx.multiplyScalar(side * (r + 0.05))));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.022, 6, false), M.brassDull));
    }
  }
  return { group: g, curve, len };
}

/** A message capsule: glass body, brass caps, a paper roll with a ribbon inside. Its long axis is x. */
export function makeCapsule(M: Mats, ribbon: THREE.Material = M.ribbon) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, order = 0) => {
    const m = new THREE.Mesh(geo, mat); m.rotation.z = Math.PI / 2; m.position.x = x; m.renderOrder = order; g.add(m); return m;
  };
  add(new THREE.CylinderGeometry(0.19, 0.19, 0.74, 24), M.paper, 0);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.13, 24), ribbon, 0.02);
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.92, 28, 1, true), M.capsule, 0, 6);
  for (const x of [-0.53, 0.53]) {
    add(new THREE.CylinderGeometry(0.33, 0.33, 0.17, 28), M.brass, x);
    add(new THREE.CylinderGeometry(0.34, 0.34, 0.045, 28), M.brassDull, x * 0.82);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.brass);
    dome.rotation.z = x > 0 ? -Math.PI / 2 : Math.PI / 2; dome.position.x = x + Math.sign(x) * 0.085; dome.scale.set(1, 0.45, 1); g.add(dome);
  }
  return g;
}
export function onCurve(obj: THREE.Object3D, curve: THREE.Curve<THREE.Vector3>, u: number, dir = 1) {
  const k = clamp(u);
  obj.position.copy(curve.getPointAt(k));
  obj.quaternion.setFromUnitVectors(V(1, 0, 0), curve.getTangentAt(k).normalize().multiplyScalar(dir));
}

/** A desktop monitor: bezel, screen (canvas texture), brass stand. Screen centre is the group origin. */
export function makeMonitor(tex: THREE.Texture, M: Mats, w = 5.4, h = 3.35) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(slab(w, h, 0.3, 0.2), M.black));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, h - 0.3), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.z = 0.157; g.add(screen);
  const edge = new THREE.Mesh(slab(w + 0.09, h + 0.09, 0.16, 0.22), M.brassDull); edge.position.z = -0.1; g.add(edge);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.8, 20), M.brass); neck.position.set(0, -h / 2 - 0.35, -0.1); g.add(neck);
  const foot = new THREE.Mesh(slab(2.0, 0.22, 1.1, 0.1), M.brassDull); foot.position.set(0, -h / 2 - 0.8, 0); g.add(foot);
  return g;
}

/** A phone (no brand): dark slab, steel rim, canvas screen with transparent corners. Screen centre is the group origin. */
export function makePhone(tex: THREE.Texture, M: Mats, w = 2.55, h = 5.3) {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(slab(w + 0.1, h + 0.1, 0.2, 0.46), M.steel); g.add(rim);
  const body = new THREE.Mesh(slab(w, h, 0.26, 0.4), M.black); g.add(body);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.14, h - 0.14), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  screen.position.z = 0.137; screen.renderOrder = 2; g.add(screen);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.055, 20), new THREE.MeshBasicMaterial({ color: col('#050404') }));
  lens.position.set(0, h / 2 - 0.24, 0.14); lens.renderOrder = 3; g.add(lens);
  for (const [y, len] of [[1.1, 0.7], [0.15, 0.45]] as const) {
    const btn = new THREE.Mesh(slab(0.09, len, 0.14, 0.04), M.steel); btn.position.set(w / 2 + 0.07, y, 0); g.add(btn);
  }
  return g;
}

/** A brass cradle for the phone (its bottom sits at y = 0). */
export function makeCradle(M: Mats, w = 3.1) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(slab(w, 0.34, 1.3, 0.12), M.brass); base.position.y = 0.17; g.add(base);
  const lip = new THREE.Mesh(slab(w * 0.82, 0.34, 0.22, 0.1), M.brassDull); lip.position.set(0, 0.48, 0.52); g.add(lip);
  for (const x of [-w / 2 + 0.18, w / 2 - 0.18]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 16), M.brass); post.position.set(x, 0.7, -0.25); g.add(post);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 12), M.brass); knob.position.set(x, 1.18, -0.25); g.add(knob);
  }
  return g;
}

/** Walnut desk top with a keyboard and a mug (top surface at y = 0, centred on x). */
export function makeDesk(M: Mats, wood: THREE.Texture) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.4, 4.6), new THREE.MeshStandardMaterial({ map: wood, envMap: M.env, envMapIntensity: 0.45, roughness: 0.45, metalness: 0.05 }));
  top.position.y = -0.2; g.add(top);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(10.56, 0.09, 0.06), M.brass); trim.position.set(0, -0.06, 2.31); g.add(trim);
  const kb = new THREE.Mesh(slab(3.3, 0.16, 1.2, 0.08), M.black); kb.position.set(-0.3, 0.09, 1.25); g.add(kb);
  const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.19, 0.09, 0.19), M.enamel, 56);
  const m = new THREE.Matrix4();
  let k = 0;
  for (let row = 0; row < 4; row++) for (let i = 0; i < 14; i++) {
    m.setPosition(-0.3 - 1.43 + i * 0.22 + (row % 2) * 0.03, 0.2, 0.9 + row * 0.23);
    keys.setMatrixAt(k++, m);
  }
  g.add(keys);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.72, 28), M.ribbon); mug.position.set(3.2, 0.36, 1.0); g.add(mug);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 10, 24), M.ribbon); handle.position.set(3.56, 0.38, 1.0); g.add(handle);
  return g;
}

/** Cushions behind the phone: the couch, without a person. */
export function makeCushions(M: Mats) {
  const g = new THREE.Group();
  const cush = (w: number, h: number, x: number, y: number, z: number, rz: number, mat: THREE.Material) => {
    const c = new THREE.Mesh(slab(w, h, 1.0, 0.55, 0.3), mat); c.position.set(x, y, z); c.rotation.z = rz; g.add(c);
  };
  const warm = new THREE.MeshStandardMaterial({ color: col('#6E3B2A'), roughness: 0.95, envMap: M.env, envMapIntensity: 0.25 });
  cush(7.6, 2.4, 0.4, 0.8, -1.6, 0.02, M.fabric);
  cush(3.3, 3.0, -2.6, 2.3, -1.4, 0.12, M.fabric);
  cush(2.7, 2.4, 3.1, 1.9, -0.9, -0.2, warm);
  return g;
}

/** The walnut wall with far brass pipes, rivets and two pressure gauges, spanning [x0, x1]. */
export function makeWall(M: Mats, x0: number, x1: number) {
  const g = new THREE.Group();
  const w = x1 - x0, wood = woodTexture(5, 8, [46, 28, 18]);
  wood.repeat.set(w / 14, 1.2);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, 22), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.7, metalness: 0, envMap: M.env, envMapIntensity: 0.25 }));
  wall.position.set((x0 + x1) / 2, 4, -3.6); g.add(wall);
  const pipe = (y: number, z: number, r: number, mat: THREE.Material) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 14), mat); p.rotation.z = Math.PI / 2; p.position.set((x0 + x1) / 2, y, z); g.add(p);
    for (let x = x0 + 2.2; x < x1; x += 6.5) {
      const clip = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.045, 6, 18), M.brass); clip.rotation.y = Math.PI / 2; clip.position.set(x, y, z); g.add(clip);
    }
  };
  pipe(8.6, -3.2, 0.2, M.brassDull); pipe(7.95, -3.35, 0.09, M.brassDull); pipe(-1.3, -3.25, 0.14, M.brassDull);
  for (let x = x0 + 5; x < x1; x += 11) {
    const gz = -3.45, gy = 6.9 + 0.3 * Math.sin(x);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.1, 12, 40), M.brass); rim.position.set(x, gy, gz); g.add(rim);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.6, 40), M.enamel); face.position.set(x, gy, gz - 0.01); g.add(face);
    const needle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.02), M.ribbon); needle.geometry.translate(0, 0.19, 0); needle.position.set(x, gy, gz + 0.02); needle.rotation.z = lerp(-1.1, 1.1, hash(x, 2)); g.add(needle);
  }
  return g;
}

/** A soft additive glow sprite (lamps). */
export function glow(color: string, size: number, opacity: number) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: col(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); s.renderOrder = 8;
  return s;
}

/** Floating dust in the lamp light; call update(t). */
export function makeDust(n: number, x0: number, x1: number) {
  const pos = new Float32Array(n * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: col('#FFD9A8'), size: 0.035, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.renderOrder = 9; pts.frustumCulled = false;
  const update = (t: number) => {
    for (let i = 0; i < n; i++) {
      const x = lerp(x0, x1, hash(i, 1)) + 0.4 * Math.sin(t * 0.13 + i);
      const y = ((hash(i, 2) * 9 + t * (0.04 + 0.06 * hash(i, 4))) % 9) - 1;
      const z = lerp(-2.6, 3.4, hash(i, 3)) + 0.3 * Math.cos(t * 0.11 + i * 2);
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    geo.attributes.position!.needsUpdate = true;
  };
  update(0);
  return { pts, update };
}

/** A hexagonal tile (flat side up in the xy plane), depth d. */
export function hexGeo(r: number, d: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3, x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 });
  g.translate(0, 0, -d / 2);
  return g;
}

export function lights(scene: THREE.Scene, warm = '#FFE3BD', rim = '#7FC6C0') {
  scene.add(new THREE.HemisphereLight(col('#FFE8CC'), col('#1A0F08'), 0.55));
  const key = new THREE.DirectionalLight(col(warm), 1.7); key.position.set(-5, 9, 8); scene.add(key);
  const back = new THREE.DirectionalLight(col(rim), 0.85); back.position.set(9, 4, -2); scene.add(back);
}
