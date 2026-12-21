// The Raspberry Pi 4 case of the SolidCraft README demo (an ILLUSTRATION: the channel's own construction from the demo's numbers, FACTS F9/F9b), rebuilt from its
// parameters as a pure function: height h (24 -> 32 mm in the hook), wall 2, board 85 x 56, a 3 mm clearance (outer 95 x 66 mm). Units are millimetres, Y is up, the case sits on
// y = 0 and is centred in X and Z. The +Z long wall carries three port openings, the +X end wall the large USB / Ethernet opening, the floor four vent slots, and "Pi 4" is
// engraved next to them. Walls are flat plates with real holes and the corners are quarter rings, so no CSG is needed and a frame of the height change costs a few milliseconds.
import * as THREE from 'three';

export const P0 = { boardW: 85, boardD: 56, wall: 2, clear: 3, r: 4, floor: 2 };
export const OW = P0.boardW + 2 * (P0.wall + P0.clear);   // 95
export const OD = P0.boardD + 2 * (P0.wall + P0.clear);   // 66

/** three openings in the +Z long wall: centre x, width, centre height above the bottom, height */
export const PORTS = [{ x: -31.3, w: 9.6, y: 9.5, h: 4.2 }, { x: -16.5, w: 8.2, y: 9.5, h: 4.2 }, { x: -3.0, w: 8.2, y: 9.5, h: 4.2 }];
/** the end opening in the +X wall (centre z = 0) */
export const END = { w: 49, y: 13, h: 15 };
/** standoff centres (x, z): the Pi's 58 x 49 mm hole pattern */
export const STAND: [number, number][] = [[-39, -24.5], [19, -24.5], [-39, 24.5], [19, 24.5]];
/** four vent slots in the floor */
export const VENTS = [-7.5, -2.5, 2.5, 7.5].map((z) => ({ x: 4, z, len: 30, w: 2.6 }));
/** the engraved text: centre and size (mm), reading along Z */
export const TXT = { x: 30, z: 0, size: 6.2 };

export interface CaseState {
  /** height in mm (24 -> 32) */
  h: number;
  /** extrude growth 0..1 (block height = h * ext) */
  ext: number;
  /** fillet progress 0..1 (corner radius = r * fil) */
  fil: number;
  /** 0 = a solid block; > 0 = hollow, the cap lifting away (1 = gone) */
  shell: number;
  /** four standoff scales 0..1 */
  so: number[];
  /** cut progress 0..1 (holes exist above 0.5) */
  ports: number; end: number; vents: number;
  /** engraved text reveal 0..1 */
  text: number;
  /** wall thickness in mm (default 2) */
  wall?: number;
  /** orange rim line on the top edge 0..1 (the rebuild's scan line) and the edge flash 0..1 */
  rim?: number; edge?: number;
}
export const FINAL = (h = 24): CaseState => ({ h, ext: 1, fil: 1, shell: 1, so: [1, 1, 1, 1], ports: 1, end: 1, vents: 1, text: 1 });

const slot = (cx: number, cy: number, len: number, w: number) => {
  const p = new THREE.Path(), r = w / 2, x0 = cx - len / 2 + r, x1 = cx + len / 2 - r;
  p.moveTo(x0, cy - r); p.lineTo(x1, cy - r); p.absarc(x1, cy, r, -Math.PI / 2, Math.PI / 2, false);
  p.lineTo(x0, cy + r); p.absarc(x0, cy, r, Math.PI / 2, Math.PI * 1.5, false);
  return p;
};
const rect = (cx: number, cy: number, w: number, h: number) => {
  const p = new THREE.Path();
  p.moveTo(cx - w / 2, cy - h / 2); p.lineTo(cx - w / 2, cy + h / 2); p.lineTo(cx + w / 2, cy + h / 2); p.lineTo(cx + w / 2, cy - h / 2); p.closePath();
  return p;
};
function rrShape(w: number, d: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  if (r < 0.02) { s.moveTo(x, y); s.lineTo(x + w, y); s.lineTo(x + w, y + d); s.lineTo(x, y + d); s.closePath(); return s; }
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
/** a flat plate (x along its length, y up, thickness centred on z = 0) with rectangular holes */
function plate(len: number, hh: number, holes: { cx: number; cy: number; w: number; h: number }[], t: number) {
  const s = new THREE.Shape();
  s.moveTo(-len / 2, 0); s.lineTo(len / 2, 0); s.lineTo(len / 2, hh); s.lineTo(-len / 2, hh); s.closePath();
  for (const o of holes) s.holes.push(rect(o.cx, o.cy, o.w, o.h));
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -t / 2);
  return g;
}
/** a quarter ring of outer radius r and wall thickness t, hh tall, in the (+X, -Z) quadrant around the origin */
function corner(r: number, t: number, hh: number) {
  const s = new THREE.Shape(), ri = Math.max(0.01, r - t);
  s.moveTo(r, 0); s.absarc(0, 0, r, 0, Math.PI / 2, false); s.lineTo(0, ri); s.absarc(0, 0, ri, Math.PI / 2, 0, true); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: hh, bevelEnabled: false, curveSegments: 14 });
  g.rotateX(-Math.PI / 2);
  return g;
}
/** an extruded outline in the XZ plane from y0 up by depth (shape y = -z) */
function slab(shape: THREE.Shape, depth: number, y0: number, curve = 14) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: curve });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  return g;
}

export const PETG = { color: 0x1b9ca4, emissive: 0x04343a };

export class CaseModel {
  group = new THREE.Group();
  body = new THREE.Group();
  mat: THREE.MeshStandardMaterial;
  edgeMat: THREE.LineBasicMaterial;
  capMat: THREE.MeshStandardMaterial;
  stand: THREE.Mesh[] = [];
  cap = new THREE.Mesh();
  txtMesh: THREE.Mesh;
  txtMat: THREE.MeshBasicMaterial;
  txtCv: HTMLCanvasElement;
  txtTex: THREE.CanvasTexture;
  cutters: { mesh: THREE.Mesh; kind: 'ports' | 'end' | 'vents' }[] = [];
  cutMats: Record<string, THREE.MeshBasicMaterial> = {};
  private key = '';
  private rimKey = '';
  aoMesh: THREE.Mesh;
  rimLine: THREE.LineLoop;
  rimMat: THREE.LineBasicMaterial;
  private owned: THREE.BufferGeometry[] = [];
  private standGeo: THREE.BufferGeometry;
  private txtKey = -1;
  state: CaseState = FINAL();

  constructor(font = 'Archivo-1000-900') {
    const phys = (o: Partial<THREE.MeshPhysicalMaterialParameters> = {}) => new THREE.MeshPhysicalMaterial({ color: PETG.color, roughness: 0.28, metalness: 0.0, emissive: PETG.emissive, emissiveIntensity: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.10, envMapIntensity: 1.25, ...o });
    this.mat = phys();
    this.capMat = phys({ transparent: true, opacity: 1 });
    this.edgeMat = new THREE.LineBasicMaterial({ color: 0x8ff0ea, transparent: true, opacity: 0.22 });
    for (const m of [this.mat, this.capMat]) { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1; }
    for (const k of ['ports', 'end', 'vents']) this.cutMats[k] = new THREE.MeshBasicMaterial({ color: 0xff7a1f, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    // standoffs: a ring with a 2.5 mm hole
    const so = new THREE.Shape(); so.absarc(0, 0, 3.1, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.absarc(0, 0, 1.25, 0, Math.PI * 2, true); so.holes.push(hole);
    this.standGeo = new THREE.ExtrudeGeometry(so, { depth: 5, bevelEnabled: false, curveSegments: 20 });
    this.standGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(this.standGeo, this.mat);
      m.position.set(STAND[i]![0], P0.floor, STAND[i]![1]);
      this.stand.push(m); this.group.add(m);
    }
    this.group.add(this.body);
    this.cap.material = this.capMat; this.group.add(this.cap);
    // engraved text decal
    this.txtCv = document.createElement('canvas'); this.txtCv.width = 512; this.txtCv.height = 256;
    this.txtTex = new THREE.CanvasTexture(this.txtCv); this.txtTex.colorSpace = THREE.SRGBColorSpace; this.txtTex.anisotropy = 8;
    this.txtMat = new THREE.MeshBasicMaterial({ map: this.txtTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.txtMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), this.txtMat);
    this.txtMesh.rotation.x = -Math.PI / 2; this.txtMesh.rotation.z = Math.PI / 2;
    this.txtMesh.position.set(TXT.x, P0.floor + 0.03, TXT.z);
    this.group.add(this.txtMesh);
    this.font = font;
    // soft occlusion on the inside of the floor: dark along the walls and around the standoffs, lighter in the middle (a baked decal)
    const ao = document.createElement('canvas'); ao.width = 1024; ao.height = 704;
    const ax = ao.getContext('2d')!; const sx = 1024 / OW, sz = 704 / OD;
    ax.fillStyle = 'rgba(0,0,0,0)'; ax.clearRect(0, 0, 1024, 704);
    const gA = ax.createRadialGradient(512, 352, 60, 512, 352, 560); gA.addColorStop(0, 'rgba(0,12,14,0)'); gA.addColorStop(0.62, 'rgba(0,12,14,0.18)'); gA.addColorStop(1, 'rgba(0,12,14,0.62)');
    ax.fillStyle = gA; ax.fillRect(0, 0, 1024, 704);
    for (const [x, z] of STAND) { const px = (x + OW / 2) * sx, pz = (z + OD / 2) * sz; const g = ax.createRadialGradient(px, pz, 6 * sx, px, pz, 15 * sx); g.addColorStop(0, 'rgba(0,10,12,0.5)'); g.addColorStop(1, 'rgba(0,10,12,0)'); ax.fillStyle = g; ax.beginPath(); ax.arc(px, pz, 16 * sx, 0, Math.PI * 2); ax.fill(); }
    const aoTex = new THREE.CanvasTexture(ao); aoTex.colorSpace = THREE.SRGBColorSpace; aoTex.anisotropy = 8;
    this.aoMesh = new THREE.Mesh(new THREE.PlaneGeometry(OW - 2 * P0.wall, OD - 2 * P0.wall), new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    this.aoMesh.rotation.x = -Math.PI / 2; this.aoMesh.position.set(0, P0.floor + 0.02, 0);
    this.group.add(this.aoMesh);
    this.rimMat = new THREE.LineBasicMaterial({ color: 0xff7a1f, transparent: true, opacity: 0, depthTest: false });
    this.rimLine = new THREE.LineLoop(new THREE.BufferGeometry(), this.rimMat); this.rimLine.renderOrder = 5; this.group.add(this.rimLine);
    // the cutters: orange prisms that sweep through a wall when it is cut
    const mk = (w: number, h: number, d: number, x: number, y: number, z: number, kind: 'ports' | 'end' | 'vents') => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.cutMats[kind]!); m.position.set(x, y, z); m.visible = false; this.group.add(m); this.cutters.push({ mesh: m, kind });
    };
    for (const p of PORTS) mk(p.w, p.h, 9, p.x, p.y, OD / 2, 'ports');
    mk(9, END.h, END.w, OW / 2, END.y, 0, 'end');
    for (const v of VENTS) mk(v.len, 5, v.w, v.x, P0.floor / 2, v.z, 'vents');
  }
  font: string;

  private clear() {
    for (const c of [...this.body.children]) { this.body.remove(c); }
    for (const g of this.owned) g.dispose();
    this.owned = [];
  }
  private add(g: THREE.BufferGeometry, mat: THREE.Material = this.mat, edges = true) {
    this.owned.push(g);
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(g, mat));
    if (edges) {
      const e = new THREE.EdgesGeometry(g, 28); this.owned.push(e);
      grp.add(new THREE.LineSegments(e, this.edgeMat));
    }
    this.body.add(grp);
    return grp;
  }

  /** (re)build the geometry for a state if its discrete keys changed */
  set(st: CaseState) {
    this.state = st;
    const hh = Math.max(0.05, st.h * st.ext), r = Math.max(0.0, P0.r * st.fil), solid = st.shell <= 0;
    const holesP = st.ports > 0.5, holesE = st.end > 0.5, holesV = st.vents > 0.5;
    const wt = st.wall ?? P0.wall;
    const key = [hh.toFixed(2), r.toFixed(2), solid ? 'S' : 'H', holesP ? 1 : 0, holesE ? 1 : 0, holesV ? 1 : 0, wt.toFixed(2)].join('|');
    if (key !== this.key) {
      this.key = key; this.clear();
      const t = wt, fl = P0.floor;
      if (solid) {
        this.add(slab(rrShape(OW, OD, r), hh, 0));
      } else {
        // the floor, with the vent slots as holes
        const fs = rrShape(OW, OD, P0.r);
        if (holesV) for (const v of VENTS) fs.holes.push(slot(v.x, -v.z, v.len, v.w));
        this.add(slab(fs, fl, 0, 14));
        const wh = Math.max(0.05, hh - fl), len = OW - 2 * P0.r, lenZ = OD - 2 * P0.r;
        // +Z long wall with the three ports
        const pz = plate(len, wh, holesP ? PORTS.map((p) => ({ cx: p.x, cy: p.y - fl, w: p.w, h: p.h })) : [], t);
        const wZp = this.add(pz); wZp.position.set(0, fl, OD / 2 - t / 2);
        const wZn = this.add(plate(len, wh, [], t)); wZn.position.set(0, fl, -OD / 2 + t / 2);
        // +X end wall with the large opening, -X wall plain (rotated about Y)
        const wXp = this.add(plate(lenZ, wh, holesE ? [{ cx: 0, cy: END.y - fl, w: END.w, h: END.h }] : [], t)); wXp.rotation.y = -Math.PI / 2; wXp.position.set(OW / 2 - t / 2, fl, 0);
        const wXn = this.add(plate(lenZ, wh, [], t)); wXn.rotation.y = Math.PI / 2; wXn.position.set(-OW / 2 + t / 2, fl, 0);
        // the four corner quarter rings
        const cg = corner(P0.r, t, wh);
        for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
          const c = this.add(cg); c.scale.set(sx, 1, -sz); c.position.set(sx * (OW / 2 - P0.r), fl, sz * (OD / 2 - P0.r));
        }
      }
    }
    if (key !== this.rimKey) {
      this.rimKey = key;
      const pts = rrShape(OW, OD, Math.max(r, 0.02)).getPoints(10).map((p) => new THREE.Vector3(p.x, hh + 0.05, -p.y));
      this.rimLine.geometry.dispose(); this.rimLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    }
    this.rimMat.opacity = Math.max(0, Math.min(1, st.rim ?? 0));
    this.rimLine.visible = this.rimMat.opacity > 0.01;
    this.edgeMat.opacity = 0.22 + 0.6 * Math.max(0, Math.min(1, st.edge ?? 0));
    // the cap lifting away at the shell step
    const capOn = st.shell > 0 && st.shell < 1;
    this.cap.visible = capOn;
    if (capOn) {
      if (!this.cap.geometry || (this.cap.geometry as THREE.BufferGeometry).userData.h !== hh) {
        this.cap.geometry?.dispose();
        const g = slab(rrShape(OW, OD, P0.r), 0.8, 0); g.userData.h = hh; this.cap.geometry = g;
      }
      const k = st.shell, e = 1 - Math.pow(1 - k, 2.2);
      this.cap.position.set(0, hh - 0.8 + e * 16, 0);
      this.cap.rotation.set(0.5 * e, 0.25 * e, -0.3 * e);
      this.capMat.opacity = 1 - Math.min(1, Math.max(0, (k - 0.25) / 0.7));
    }
    // standoffs rise from the floor
    for (let i = 0; i < 4; i++) {
      const s = Math.max(0, Math.min(1, st.so[i] ?? 1));
      const m = this.stand[i]!; m.visible = s > 0.001 && st.shell > 0; m.scale.set(1, Math.max(0.001, s), 1);
    }
    // the cutters
    for (const c of this.cutters) {
      const p = c.kind === 'ports' ? st.ports : c.kind === 'end' ? st.end : st.vents;
      c.mesh.visible = p > 0.02 && p < 0.98;
    }
    // the engraved text
    const nl = [0.1, 0.28, 0.46, 0.635].filter((th) => st.text >= th).length;   // the four letters appear one by one, on the four key strokes of the sound cue
    this.txtMesh.visible = nl > 0 && st.shell > 0;
    this.aoMesh.visible = st.shell > 0;
    if (nl !== this.txtKey) { this.txtKey = nl; this.paintText(nl); }
  }

  /** cutter visuals: opacity per kind (0..1) set by the plate */
  cutLook(kind: 'ports' | 'end' | 'vents', p: number) {
    const a = Math.max(0, Math.sin(Math.min(1, Math.max(0, p)) * Math.PI));
    for (const c of this.cutters) {
      if (c.kind !== kind) continue;
      c.mesh.visible = p > 0.02 && p < 0.98;
      const s = 0.35 + 0.65 * Math.min(1, p * 1.6);
      c.mesh.scale.setScalar(s);
      this.cutMats[kind]!.opacity = 0.55 * a;
    }
  }

  private paintText(n: number) {
    const c = this.txtCv.getContext('2d')!;
    c.clearRect(0, 0, 512, 256);
    if (n <= 0) { this.txtTex.needsUpdate = true; return; }
    c.save();
    c.font = `900 150px "${this.font}"`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const full = 'Pi 4', W = c.measureText(full).width, x0 = 256 - W / 2, w1 = c.measureText(full.slice(0, n)).width;
    c.beginPath(); c.rect(0, 0, n >= 4 ? 512 : x0 + w1 + 5, 256); c.clip();   // reveal letter by letter, left to right
    c.fillStyle = 'rgba(210,255,252,0.55)'; c.fillText(full, 258, 134);          // the lit lower lip of the engraving
    c.fillStyle = 'rgba(2,40,44,0.92)'; c.fillText(full, 256, 128);              // the dark cut
    c.restore();
    this.txtTex.needsUpdate = true;
  }

  dispose() { this.clear(); this.standGeo.dispose(); this.cap.geometry?.dispose(); }
}
