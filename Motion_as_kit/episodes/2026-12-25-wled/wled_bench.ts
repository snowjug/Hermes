// The WLED plate's workbench close-up (ILLUSTRATION): a dark wooden table, an ESP32 dev board, a 40-LED strip in an S curve,
// three wires (power, data, ground) that draw themselves on, and a USB cable. Its own small three.js scene.
import * as THREE from 'three';
import { clamp, mulberry32 } from '@engine/util';
import { Glows, srgbToLin, type V3 } from '@ep/wled_world';
import type { RGB } from '@ep/wled_fx';

export const BENCH_LEDS = 40;

function woodTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 640;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#2B1D17'; c.fillRect(0, 0, 1024, 640);
  const r = mulberry32(7);
  for (let i = 0; i < 260; i++) {
    const y = r() * 640, h = 1 + r() * 5, l = r() < 0.5 ? `rgba(90,58,40,${0.12 + r() * 0.2})` : `rgba(12,7,5,${0.15 + r() * 0.3})`;
    c.fillStyle = l; c.beginPath(); c.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 64) c.lineTo(x, y + Math.sin(x * 0.006 + i) * 6 * r());
    c.lineTo(1024, y + h); for (let x = 1024; x >= 0; x -= 64) c.lineTo(x, y + h + Math.sin(x * 0.006 + i) * 4);
    c.fill();
  }
  for (const py of [160, 320, 480]) { c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, py, 1024, 3); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class Bench {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 200);
  leds: THREE.InstancedMesh;
  glows = new Glows(200, 4.5);
  curve: THREE.CatmullRomCurve3;
  ledPos: THREE.Vector3[] = [];
  wires: { mesh: THREE.Mesh; n: number; curve: THREE.CatmullRomCurve3 }[] = [];
  ghosts: THREE.Mesh[] = [];
  fuseBody = new THREE.Group();
  usb: { mesh: THREE.Mesh; n: number };
  usbCurve: THREE.CatmullRomCurve3;
  spot: THREE.PointLight;
  private col = new THREE.Color();

  constructor() {
    const S = this.scene;
    S.background = new THREE.Color('#0A0D18');
    S.add(new THREE.AmbientLight(0x4a5480, 1.0));
    const key = new THREE.DirectionalLight(0xffe2c0, 2.3); key.position.set(4, 8, 4); S.add(key);
    const rim = new THREE.DirectionalLight(0x6c8cff, 1.5); rim.position.set(-6, 4, -5); S.add(rim);
    this.spot = new THREE.PointLight(0xffaa40, 0, 9, 1.6); this.spot.position.set(1.5, 1.2, 0.4); S.add(this.spot);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(36, 22), new THREE.MeshLambertMaterial({ map: woodTexture() }));
    table.rotateX(-Math.PI / 2); table.position.y = -0.02; S.add(table);
    // soft contact shadows, so the parts sit on the table
    this.shadow(3.9, 2.4, -3.2, 0.42, 0.75);
    this.shadow(2.7, 1.9, -1.2, 2.6, 0.7);
    this.board(new THREE.Vector3(-3.3, 0, 0.3));
    // the strip: an S curve from just right of the board
    const pts: V3[] = [[-0.55, 0.06, 0.3], [0.7, 0.06, 0.9], [1.9, 0.06, 1.25], [3.1, 0.06, 0.7], [3.5, 0.06, -0.3], [2.7, 0.06, -1.15], [1.4, 0.06, -1.3], [0.3, 0.06, -1.05], [-0.4, 0.06, -1.6], [0.3, 0.06, -2.25], [1.9, 0.06, -2.4], [3.6, 0.06, -2.2]];
    this.curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
    S.add(new THREE.Mesh(ribbon(this.curve, 0.46, 260), new THREE.MeshLambertMaterial({ color: new THREE.Color('#B9BFCC'), side: THREE.DoubleSide })));
    const under = ribbon(this.curve, 0.62, 260); under.translate(0.1, -0.055, 0.14);
    S.add(new THREE.Mesh(under, new THREE.MeshBasicMaterial({ color: new THREE.Color('#000000'), transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })));
    const pkg = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.07, 0.2), new THREE.MeshLambertMaterial({ color: new THREE.Color('#D6D3CF') }), BENCH_LEDS);
    this.leds = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.025, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), BENCH_LEDS);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < BENCH_LEDS; i++) {
      const u = (i + 0.6) / (BENCH_LEDS + 0.4), p = this.curve.getPointAt(u), tg = this.curve.getTangentAt(u);
      q.setFromAxisAngle(up, Math.atan2(tg.x, tg.z));
      m4.compose(new THREE.Vector3(p.x, 0.1, p.z), q, new THREE.Vector3(1, 1, 1)); pkg.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(p.x, 0.145, p.z), q, new THREE.Vector3(1, 1, 1)); this.leds.setMatrixAt(i, m4);
      this.leds.setColorAt(i, this.col.setRGB(0.2, 0.2, 0.2));
      this.ledPos.push(new THREE.Vector3(p.x, 0.17, p.z));
    }
    S.add(pkg, this.leds, this.glows.mesh);
    // the wires: power and ground come from a 5 V supply, data from the board, and the grounds are joined
    const start = this.curve.getPointAt(0);
    const wire = (from: V3, mid: V3[], to: V3, color: string) => {
      const c = new THREE.CatmullRomCurve3([from, ...mid, to].map((p) => new THREE.Vector3(...p)));
      const g = new THREE.TubeGeometry(c, 80, 0.055, 10, false);
      const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: new THREE.Color(color), emissive: new THREE.Color(color).multiplyScalar(0.18) }));
      S.add(mesh); this.wires.push({ mesh, n: g.index!.count, curve: c });
      const ghost = new THREE.Mesh(g.clone(), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0, depthWrite: false }));
      S.add(ghost); this.ghosts.push(ghost);
    };
    this.psu(new THREE.Vector3(-1.35, 0, 2.45));
    wire([-0.85, 0.62, 2.05], [[-0.55, 0.85, 1.45], [-0.78, 0.35, 0.75]], [start.x, 0.12, start.z + 0.02], '#E5484D');
    wire([-2.45, 0.3, 1.0], [[-1.9, 0.72, 1.2], [-1.15, 0.55, 0.45]], [start.x + 0.14, 0.12, start.z - 0.13], '#3DD68C');
    wire([-1.25, 0.62, 2.05], [[-0.95, 0.8, 1.55], [-0.95, 0.3, 0.85]], [start.x, 0.12, start.z + 0.18], '#E8E8EE');
    wire([-1.65, 0.62, 2.05], [[-2.05, 0.85, 1.85], [-2.9, 0.75, 1.55]], [-3.2, 0.3, 1.0], '#E8E8EE');
    // as in the official 5 V diagram: a fuse on the supply's positive lead, and the board powered from it (VIN)
    const feed = this.wires[0]!.curve, tap = feed.getPointAt(0.36);
    this.fuse(feed.getPointAt(0.18), feed.getTangentAt(0.18));
    wire([tap.x, tap.y, tap.z], [[-1.6, 1.15, 1.75], [-3.4, 1.1, 1.9], [-4.25, 0.7, 1.45]], [-4.2, 0.28, 0.99], '#E5484D');
    const uc = new THREE.CatmullRomCurve3([[-4.75, 0.2, 0.3], [-5.6, 0.14, 0.5], [-6.6, 0.1, 1.8], [-9, 0.1, 2.4]].map((p) => new THREE.Vector3(...(p as V3))));
    const ug = new THREE.TubeGeometry(uc, 60, 0.11, 10, false);
    const um = new THREE.Mesh(ug, new THREE.MeshLambertMaterial({ color: new THREE.Color('#1B1E2B') })); S.add(um);
    this.usb = { mesh: um, n: ug.index!.count };
    this.usbCurve = uc;
  }

  /** a soft dark patch under a part */
  private shadow(w: number, h: number, x: number, z: number, opacity: number) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256);
    c.filter = 'blur(24px)'; c.fillStyle = '#fff'; c.beginPath(); c.roundRect(56, 56, 144, 144, 44); c.fill();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: new THREE.CanvasTexture(cv), transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, -0.012, z);
    this.scene.add(m);
  }

  /** a plain 5 V power supply with its terminals on top */
  private psu(at: THREE.Vector3) {
    const g = new THREE.Group(); g.position.copy(at);
    const lm = (c: string) => new THREE.MeshLambertMaterial({ color: new THREE.Color(c) });
    const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); };
    add(1.9, 0.55, 1.0, 0, 0.29, 0, lm('#8E96A6'));
    for (const x of [0.5, 0.1, -0.3]) add(0.18, 0.1, 0.18, x, 0.62, -0.4, lm('#D9B45A'));
    for (let i = 0; i < 5; i++) add(0.06, 0.012, 0.6, -0.78 + i * 0.1, 0.571, 0.05, lm('#545B68'));
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#8E96A6'; c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#141821'; c.textAlign = 'center'; c.font = 'bold 72px sans-serif'; c.fillText('5 V', 128, 90);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshLambertMaterial({ map: tex }));
    lbl.rotation.x = -Math.PI / 2; lbl.position.set(0.45, 0.57, 0.18); g.add(lbl);
    this.scene.add(g);
  }

  /** a glass fuse in line with the wire (shown once the wire is) */
  private fuse(at: THREE.Vector3, dir: THREE.Vector3) {
    const g = this.fuseBody;
    const cyl = (r: number, h: number, y: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), m); o.position.y = y; g.add(o); };
    cyl(0.12, 0.36, 0, new THREE.MeshLambertMaterial({ color: new THREE.Color('#DDE6F2'), emissive: new THREE.Color('#2A3346'), transparent: true, opacity: 0.85 }));
    for (const y of [-0.22, 0.22]) cyl(0.14, 0.1, y, new THREE.MeshLambertMaterial({ color: new THREE.Color('#C9CDD6') }));
    g.position.copy(at);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.visible = false;
    this.scene.add(g);
  }

  private board(at: THREE.Vector3) {
    const g = new THREE.Group(); g.position.copy(at);
    const lm = (c: string) => new THREE.MeshLambertMaterial({ color: new THREE.Color(c) });
    const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); };
    add(2.8, 0.14, 1.55, 0, 0.12, 0, lm('#16306B'));
    add(1.05, 0.2, 1.05, 0.55, 0.29, 0, lm('#C3C9D4'));
    add(0.36, 0.03, 1.05, 1.22, 0.2, 0, lm('#0E1C45'));
    for (let i = 0; i < 4; i++) add(0.05, 0.012, 0.8, 1.12 + i * 0.07, 0.22, (i % 2) * 0.12 - 0.06, lm('#C9A24B'));
    add(0.42, 0.2, 0.52, -1.3, 0.27, 0, lm('#BFC5CF'));
    add(0.36, 0.14, 0.36, -0.62, 0.22, 0.02, lm('#15161C'));
    for (const z of [-0.45, 0.45]) { add(0.22, 0.09, 0.18, -1.05, 0.23, z, lm('#C9CDD6')); add(0.1, 0.05, 0.08, -1.05, 0.3, z, lm('#222')); }
    const gold = lm('#D9B45A');
    for (let i = 0; i < 15; i++) for (const z of [-0.68, 0.68]) add(0.09, 0.14, 0.09, -0.95 + i * 0.145, 0.26, z, gold);
    // the module's printed label
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#C3C9D4'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#7C8391'; c.lineWidth = 4; c.strokeRect(14, 14, 228, 228);
    c.fillStyle = '#242A36'; c.textAlign = 'center'; c.font = 'bold 58px sans-serif'; c.fillText('ESP32', 128, 140);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), new THREE.MeshLambertMaterial({ map: tex }));
    lbl.rotation.x = -Math.PI / 2; lbl.position.set(0.55, 0.392, 0); g.add(lbl);
    this.scene.add(g);
  }

  /** wires: 0..1 reveal of each (ghost: faint preview of all); colours: per LED (sRGB); white: the strip's overall glow for the point light */
  update(o: { wires: number[]; usb: number; colours: RGB[]; t: number; ghost?: number }) {
    for (const g of this.ghosts) { const m = g.material as THREE.MeshBasicMaterial; m.opacity = 0.22 * (o.ghost ?? 0); g.visible = m.opacity > 0.005; }
    this.wires.forEach((w, i) => {
      const k = clamp(o.wires[i] ?? 0);
      w.mesh.visible = k > 0.001;
      w.mesh.geometry.setDrawRange(0, Math.floor(w.n * k / 6) * 6);
    });
    this.fuseBody.visible = (o.wires[0] ?? 0) > 0.2;
    this.usb.mesh.visible = o.usb > 0.001;
    this.usb.mesh.geometry.setDrawRange(0, Math.floor(this.usb.n * clamp(o.usb) / 6) * 6);
    this.glows.reset();
    let r0 = 0, g0 = 0, b0 = 0;
    for (let i = 0; i < BENCH_LEDS; i++) {
      const c = o.colours[i]!, r = srgbToLin(c[0]), g = srgbToLin(c[1]), b = srgbToLin(c[2]);
      this.leds.setColorAt(i, this.col.setRGB(r * 1.35 + 0.05, g * 1.35 + 0.05, b * 1.35 + 0.06));
      const p = this.ledPos[i]!;
      if (r + g + b > 0.02) this.glows.add(p.x, p.y + 0.02, p.z, r * 0.42, g * 0.42, b * 0.42, 0.55);
      r0 += r; g0 += g; b0 += b;
    }
    this.leds.instanceColor!.needsUpdate = true;
    this.glows.commit();
    const m = Math.max(r0, g0, b0);
    this.spot.color.setRGB(m ? r0 / m : 1, m ? g0 / m : 0.6, m ? b0 / m : 0.3);
    this.spot.intensity = Math.min(5, m * 0.2);
  }

  look(p: V3, l: V3, fov: number) {
    this.camera.fov = fov; this.camera.position.set(...p); this.camera.lookAt(...l); this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
  }
}

function ribbon(curve: THREE.Curve<THREE.Vector3>, width: number, seg: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, p = curve.getPointAt(u), t = curve.getTangentAt(u), n = new THREE.Vector3().crossVectors(t, up).normalize().multiplyScalar(width / 2);
    pos.push(p.x + n.x, 0.05, p.z + n.z, p.x - n.x, 0.05, p.z - n.z);
    if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
