// The breadth vignettes of the SolidCraft video: ASSEMBLY (two gears on a base, an exploded view that assembles, then a motion study), SHEET METAL (an L bracket that unfolds into a flat
// pattern) and PRINT (the Pi case printed layer by layer: a clip plane, a hot orange layer and a nozzle). All three are the channel's own ILLUSTRATION of what the README lists.
// Pure functions of time: each `update(u)` poses everything from a local time u (seconds since the vignette began).
import * as THREE from 'three';
import { P0, OW, OD, PETG, type CaseModel } from './sc_case';

const ease = { outBack: (x: number, s = 1.7) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2), inOut: (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2), outCubic: (x: number) => 1 - Math.pow(1 - x, 3) };
const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (u: number, a: number, b: number) => cl((u - a) / (b - a));

const METAL = (color: number, rough = 0.36, metal = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: 1.4 });
const HOT_C = new THREE.Color(0xff6a1a), HOT_E = new THREE.Color(0xff5a10), PETG_C = new THREE.Color(PETG.color), PETG_E = new THREE.Color(PETG.emissive), COOL_C = new THREE.Color(0x2a2f36);

// ------------------------------------------------------------------ gears
function gearGeo(N: number, rRoot: number, rTip: number, thick: number, hole: number) {
  const s = new THREE.Shape(), d = (Math.PI * 2) / N;
  const prof: [number, number][] = [[0, rRoot], [0.18, rRoot], [0.32, rTip], [0.58, rTip], [0.72, rRoot]];
  let first = true;
  for (let i = 0; i < N; i++) for (const [f, r] of prof) { const a = (i + f) * d, x = r * Math.cos(a), y = r * Math.sin(a); if (first) { s.moveTo(x, y); first = false; } else s.lineTo(x, y); }
  s.closePath();
  const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.3, bevelSegments: 1, curveSegments: 12 });
  g.rotateX(-Math.PI / 2);
  return g;
}

export class GearAssembly {
  group = new THREE.Group();
  A: THREE.Mesh; B: THREE.Mesh; baseM: THREE.Mesh; pins: THREE.Mesh[] = [];
  readonly NA = 12; readonly NB = 18; readonly rpA = 18; readonly rpB = 27;
  private tealC = new THREE.Color(PETG.color); private graphiteC = new THREE.Color(0x2b3037);
  constructor() {
    const mA = METAL(0x2aa9af, 0.34, 0.15), mB = METAL(0xff8a3a, 0.38, 0.55), mBase = METAL(0x2b3037, 0.5, 0.4), mPin = METAL(0xcaa95a, 0.3, 0.9);
    this.A = new THREE.Mesh(gearGeo(this.NA, this.rpA - 3.4, this.rpA + 2.6, 8, 3.2), mA);
    this.B = new THREE.Mesh(gearGeo(this.NB, this.rpB - 3.4, this.rpB + 2.6, 8, 3.2), mB);
    const bs = new THREE.Shape(), w = 118, d = 70, r = 7; bs.moveTo(-w / 2 + r, -d / 2); bs.lineTo(w / 2 - r, -d / 2); bs.absarc(w / 2 - r, -d / 2 + r, r, -Math.PI / 2, 0, false); bs.lineTo(w / 2, d / 2 - r); bs.absarc(w / 2 - r, d / 2 - r, r, 0, Math.PI / 2, false);
    bs.lineTo(-w / 2 + r, d / 2); bs.absarc(-w / 2 + r, d / 2 - r, r, Math.PI / 2, Math.PI, false); bs.lineTo(-w / 2, -d / 2 + r); bs.absarc(-w / 2 + r, -d / 2 + r, r, Math.PI, Math.PI * 1.5, false);
    const bg = new THREE.ExtrudeGeometry(bs, { depth: 3, bevelEnabled: false, curveSegments: 8 }); bg.rotateX(-Math.PI / 2);
    this.baseM = new THREE.Mesh(bg, mBase);
    const dc = this.rpA + this.rpB;
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 16, 20).translate(0, 8, 0), mPin); p.position.set(sx * dc / 2 + (sx < 0 ? -0 : 0), 3, 0); this.pins.push(p); this.group.add(p);
    }
    this.group.add(this.baseM, this.A, this.B);
    this.group.visible = false;
  }
  /** u = seconds since the vignette began; `rot` = the motion-study angle of gear A; returns the 0..1 assembled progress */
  update(u: number, motion: number) {
    const dc = this.rpA + this.rpB, g = this.group;
    g.visible = u > -0.001 && u < 99;
    const pop = ease.outCubic(seg(u, 0, 0.35));
    g.scale.setScalar(0.78 + 0.22 * pop);                    // the base plate takes over from the case's collapsed footprint (95 mm -> 118 mm), the gears grow out of it
    // the hand-over from the case: the plate starts as the case's own slab (PETG teal, 95 x 66 mm) and turns graphite and 118 x 70 mm over 0.3 s (the dark plate at 0.78 scale dipped the picture to luminance 24)
    this.baseM.scale.set(1.032 - 0.032 * pop, 1, 1.209 - 0.209 * pop);
    (this.baseM.material as THREE.MeshStandardMaterial).color.copy(this.tealC).lerp(this.graphiteC, ease.outCubic(seg(u, 0, 0.3)));
    // exploded: the gears hover above their pins, then drop on (B a little later)
    const dA = ease.inOut(seg(u, 0.55, 1.05)), dB = ease.inOut(seg(u, 0.78, 1.28));
    this.pins.forEach((p, i) => { p.scale.y = 0.2 + 0.8 * ease.outCubic(seg(u, 0.2 + i * 0.1, 0.7 + i * 0.1)); });
    this.A.position.set(-dc / 2, 3 + 22 * (1 - dA), 0); this.B.position.set(dc / 2, 3 + 22 * (1 - dB), 0);
    this.A.scale.setScalar(Math.max(0.001, ease.outBack(seg(u, 0.05, 0.5), 1.4))); this.B.scale.setScalar(Math.max(0.001, ease.outBack(seg(u, 0.15, 0.6), 1.4)));
    this.baseM.position.y = 0;
    const th = motion;
    this.A.rotation.y = th;
    this.B.rotation.y = -th * (this.NA / this.NB) + Math.PI / this.NB + 0.0;
    return Math.min(dA, dB);
  }
}

// ------------------------------------------------------------------ sheet metal: an L bracket that unfolds
export class Bracket {
  group = new THREE.Group();
  hingeA = new THREE.Group(); hingeB = new THREE.Group();
  flat = new THREE.Group();
  readonly BW = 70; readonly BD = 40; readonly BEND = 5; readonly FL = 30; readonly T = 2;
  private flatMat = new THREE.LineBasicMaterial({ color: 0xff7a1f, transparent: true, opacity: 0, depthTest: false });
  /** the sheet metal: main.ts raises its roughness for a moment while the flange passes the key light's mirror angle (a 3-frame white-out with a bloom halo) */
  readonly mat = METAL(0xaeb5bd, 0.36, 0.88);
  constructor() {
    const mat = this.mat;
    const plateGeo = (len: number, holes: [number, number, number][]) => {
      const s = new THREE.Shape(); s.moveTo(-this.BW / 2, 0); s.lineTo(this.BW / 2, 0); s.lineTo(this.BW / 2, len); s.lineTo(-this.BW / 2, len); s.closePath();
      for (const [x, y, r] of holes) { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); }
      const g = new THREE.ExtrudeGeometry(s, { depth: this.T, bevelEnabled: false, curveSegments: 14 });
      g.rotateX(-Math.PI / 2);                                  // thickness up (+y), the plate's length runs along -z
      return g;
    };
    // base: from z = +BD/2 down to -BD/2 (length BD along -z starting at +20)
    const base = new THREE.Mesh(plateGeo(this.BD, [[-22, 12, 3.2], [22, 12, 3.2]]), mat); base.position.set(0, 0, this.BD / 2);
    // bend zone then the flange, each hinged at the end of the previous one (about X)
    this.hingeA.position.set(0, this.T / 2, -this.BD / 2);
    const bend = new THREE.Mesh(plateGeo(this.BEND, []), mat); bend.position.set(0, -this.T / 2, 0);
    this.hingeB.position.set(0, 0, -this.BEND);
    const flange = new THREE.Mesh(plateGeo(this.FL, [[-20, 15, 3.2], [20, 15, 3.2]]), mat); flange.position.set(0, -this.T / 2, 0);
    this.hingeA.add(bend, this.hingeB); this.hingeB.add(flange);
    this.group.add(base, this.hingeA);
    for (const m of [base, bend, flange]) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), new THREE.LineBasicMaterial({ color: 0xe8eef5, transparent: true, opacity: 0.35 })); m.add(e); }
    // the flat pattern outline (orange): the rectangle BW x (BD + BEND + FL) with the four hole circles, on the bench
    const L = this.BD + this.BEND + this.FL, z0 = this.BD / 2, z1 = this.BD / 2 - L;
    const rect: THREE.Vector3[] = [new THREE.Vector3(-this.BW / 2, 0.06, z0), new THREE.Vector3(this.BW / 2, 0.06, z0), new THREE.Vector3(this.BW / 2, 0.06, z1), new THREE.Vector3(-this.BW / 2, 0.06, z1)];
    this.flat.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(rect), this.flatMat));
    const circ = (cx: number, cz: number, r = 3.2) => new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 28 }, (_, i) => new THREE.Vector3(cx + r * Math.cos((i / 28) * Math.PI * 2), 0.06, cz + r * Math.sin((i / 28) * Math.PI * 2)))), this.flatMat);
    for (const [x, zz] of [[-22, z0 - 12], [22, z0 - 12], [-20, z0 - this.BD - this.BEND - 15], [20, z0 - this.BD - this.BEND - 15]]) this.flat.add(circ(x, zz));
    this.group.add(this.flat);
    this.group.visible = false;
  }
  /** phi = the bend angle in degrees (90 = folded, 0 = flat); `flatK` 0..1 shows the flat pattern outline */
  update(u: number, phi: number, flatK: number) {
    const pop = ease.outBack(seg(u, 0, 0.45), 1.5);
    this.group.visible = u > -0.001;
    this.group.scale.setScalar(0.2 + 0.8 * pop);
    const r = (phi * Math.PI) / 180;
    this.hingeA.rotation.x = r / 2; this.hingeB.rotation.x = r / 2;
    this.flatMat.opacity = flatK;
    this.flat.visible = flatK > 0.01;
  }
}

// ------------------------------------------------------------------ print: the case printed layer by layer
export class PrintRig {
  group = new THREE.Group();
  plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
  hot: THREE.Mesh;
  hotMat = new THREE.MeshStandardMaterial({ color: 0xff6a1a, emissive: 0xff5a10, emissiveIntensity: 2.2, roughness: 0.5, transparent: true });
  nozzle = new THREE.Group();
  light = new THREE.PointLight(0xff7a2a, 0, 90, 1.6);
  plate: THREE.Mesh;
  private hotKey = '';
  private wasOn = false;
  constructor(private cs: CaseModel) {
    for (const m of [cs.mat, cs.edgeMat as unknown as THREE.Material]) m.clippingPlanes = [this.plane];
    // the build plate: a thin dark sheet with a lighter rim, a little bigger than the part
    const pg = new THREE.BoxGeometry(OW + 46, 1.6, OD + 46);
    this.plate = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0x23272d, roughness: 0.5, metalness: 0.6, envMapIntensity: 1.2 }));
    this.plate.position.y = -0.9;
    this.hot = new THREE.Mesh(new THREE.BufferGeometry(), this.hotMat);
    // the hot end: a brass heater block with the nozzle cone and a glowing tip, a heat-break and a stack of aluminium fins on top
    const alu = METAL(0x939ca7, 0.3, 0.85), steel = METAL(0x4b525b, 0.4, 0.8), brass = METAL(0xc9a24a, 0.3, 0.9);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7, 16).rotateX(Math.PI), brass); cone.position.y = 8.2;
    const block = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 12), brass); block.position.y = 15.2;
    const brk = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 3.2, 14), steel); brk.position.y = 20.3;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffa860 })); tip.position.y = 4.4;
    this.nozzle.add(cone, block, brk, tip);
    for (let i = 0; i < 7; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(17, 1.1, 14), alu); fin.position.y = 23 + i * 2.5; this.nozzle.add(fin); }
    const duct = new THREE.Mesh(new THREE.BoxGeometry(17, 15, 3.5), METAL(0x23272d, 0.5, 0.3)); duct.position.set(0, 29.5, -8.8); this.nozzle.add(duct);
    this.group.add(this.plate, this.hot, this.nozzle);
    this.group.visible = false;
  }
  /** clipY = the print height (mm); the part's materials are clipped above it and a hot layer + the nozzle ride on it; `lift` 0..1 = the print is done: the nozzle rises out of the frame (95 mm) and the glow cools into the part's own colour */
  update(u: number, clipY: number, on: boolean, lift = 0) {
    const g = this.group; g.visible = on;
    const part = this.cs;
    this.plane.normal.set(0, -1, 0); this.plane.constant = on ? clipY : 1000;
    if (on !== this.wasOn) { this.wasOn = on; part.mat.side = on ? THREE.DoubleSide : THREE.FrontSide; part.mat.needsUpdate = true; }
    if (!on) { this.light.intensity = 0; return; }
    // the hot layer: the floor slab outline below the floor's top, the wall ring above it
    const floorTop = P0.floor, y = Math.max(0.2, clipY);
    const key = (y < floorTop ? 'F' : 'R') + (this.cs.state.wall ?? P0.wall).toFixed(1);
    if (key !== this.hotKey) {
      this.hotKey = key;
      const sh = rr(OW, OD, P0.r);
      if (y >= floorTop) { const hole = rr(OW - 2 * (this.cs.state.wall ?? P0.wall), OD - 2 * (this.cs.state.wall ?? P0.wall), Math.max(0.5, P0.r - (this.cs.state.wall ?? P0.wall))); sh.holes.push(new THREE.Path(hole.getPoints(14))); }
      this.hot.geometry.dispose(); this.hot.geometry = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false, curveSegments: 12 }).rotateX(-Math.PI / 2);
    }
    this.hot.position.y = Math.min(y, this.cs.state.h) - 0.1;
    // the nozzle rides the perimeter of the layer
    const per = 2 * (OW - 2 * P0.r) + 2 * (OD - 2 * P0.r) + 2 * Math.PI * P0.r, sp = 180, s = (u * sp) % per;
    // the hot end heats up over 0.3 s (the light and the glow used to switch on in one frame: +28 luminance); the first layer is a slab and glows less than the wall ring (a pure orange-white slab read as a light source)
    const heat = cl(u / 0.3), cap = 1.5 + 0.7 * cl((y - (floorTop - 0.8)) / 1.2);
    // the slab of the first layer dissolves into the floor over the last millimetre (it vanished in one frame, -11.7 luminance, when the layer became the wall ring; a colour lerp to the PETG teal passed through a muddy pink); `lift` dissolves everything at the end of the print
    const cool = y < floorTop ? cl((y - (floorTop - 1.0)) / 1.0) : 0, fade = Math.max(lift, cool), ringIn = y >= floorTop ? cl((y - floorTop) / 0.7) : 1;   // the wall ring fades in over its first 0.7 mm (it popped in within one frame at 59.53)
    this.hotMat.emissiveIntensity = (0.3 + (cap - 0.3) * heat) * (1 - fade) * ringIn; this.hotMat.opacity = (1 - fade) * ringIn;
    this.hotMat.color.copy(COOL_C).lerp(HOT_C, ease.outCubic(heat)); this.hotMat.emissive.copy(HOT_E);
    const p = this.along(s);
    this.nozzle.position.set(p[0], this.hot.position.y + 0.5 + 95 * lift, p[1]);
    this.light.position.set(p[0], this.hot.position.y + 9, p[1]); this.light.intensity = 700 * heat * (1 - lift);
    // the decals of the finished part must not float above the cut
    part.aoMesh.visible = clipY > P0.floor + 0.3; part.txtMesh.visible = clipY > P0.floor + 0.3 && part.txtMesh.visible;
  }
  private along(s: number): [number, number] {
    const w = OW / 2 - 1, d = OD / 2 - 1, a = OW - 2 * P0.r, b = OD - 2 * P0.r;
    const pts: [number, number][] = [[-w + P0.r, d], [w - P0.r, d], [w, d - P0.r], [w, -d + P0.r], [w - P0.r, -d], [-w + P0.r, -d], [-w, -d + P0.r], [-w, d - P0.r]];
    const lens = pts.map((q, i) => Math.hypot(pts[(i + 1) % 8]![0] - q[0], pts[(i + 1) % 8]![1] - q[1]));
    const tot = lens.reduce((x, y) => x + y, 0); let k = (s / (2 * (a + b) + 2 * Math.PI * P0.r)) * tot;
    for (let i = 0; i < 8; i++) { if (k <= lens[i]!) { const q = pts[i]!, n = pts[(i + 1) % 8]!, f = k / lens[i]!; return [q[0] + (n[0] - q[0]) * f, q[1] + (n[1] - q[1]) * f]; } k -= lens[i]!; }
    return pts[0]!;
  }
}
function rr(w: number, d: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false); s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
