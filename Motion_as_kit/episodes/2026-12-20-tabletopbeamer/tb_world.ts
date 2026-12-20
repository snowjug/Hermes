// TableTop Beamer video: the 3D set. A dark room, a wooden table, an illustrative sci-fi board, miniatures, a castle for the RPG part, the ceiling projector with
// its beam and dust, a USB camera and a Raspberry Pi on the same mount, a PC with a monitor and a phone. Every lit surface gets its light from the projection
// texture (tb_proj.ts) through the projector's perspective, so what the projector "draws" falls on the board, the table and the figures alike.
// Everything is built once; the plate moves things as a pure function of time. All of it is the channel's own ILLUSTRATION.
import * as THREE from 'three';
import { RoundedBox } from './tb_rbox';
import { GLSL_COMMON } from '@engine/glsl/common';
import { hash, TAU } from '@engine/util';
import { BW, BD, TW, TD, paintBoard, paintTable } from './tb_art';
import type { Projection } from './tb_proj';

export const PROJ_H = 40;
export type V3 = [number, number, number];

const tex = (c: HTMLCanvasElement, srgb = true, aniso = 8) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
};

export class World {
  scene = new THREE.Scene();
  proj: { [k: string]: THREE.IUniform } = {};
  ambient = new THREE.AmbientLight(0x4a6aa8, 0.5);
  rim = new THREE.DirectionalLight(0x86a6e8, 1.1);
  fireLights: THREE.PointLight[] = [];
  // dynamic parts the plate drives
  token!: THREE.Group;
  minis: THREE.Group[] = [];
  creature!: THREE.Group;
  castle!: THREE.Group;
  mat!: THREE.Mesh;
  board!: THREE.Mesh;
  table!: THREE.Mesh;
  projector = new THREE.Group();
  lensGlow!: THREE.Mesh;
  beam!: THREE.Mesh;
  beamMat!: THREE.ShaderMaterial;
  beamCore!: THREE.Mesh;
  beamCoreMat!: THREE.ShaderMaterial;
  dustMat!: THREE.ShaderMaterial;
  camRig = new THREE.Group();
  camFrustum!: THREE.Group;
  camFrustumMat = new THREE.MeshBasicMaterial({ color: 0x34e7a9, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  rigLight!: THREE.PointLight;
  castleLight = new THREE.PointLight(0xfff1de, 0, 11, 2);
  pi = new THREE.Group();
  pc = new THREE.Group();
  monitor = new THREE.Group();
  monitorTex!: THREE.CanvasTexture;
  monitorScr!: THREE.Mesh;
  cubes = new THREE.Group();
  pcLight!: THREE.PointLight;
  pcLed!: THREE.Mesh;
  piLight!: THREE.PointLight;
  monitorCv: HTMLCanvasElement;
  phone = new THREE.Group();
  phoneTex!: THREE.CanvasTexture;
  phoneCv: HTMLCanvasElement;
  streamMat!: THREE.ShaderMaterial;
  stream!: THREE.Mesh;
  shadows: THREE.Mesh[] = [];
  anchors: Record<string, THREE.Vector3> = {};

  constructor(private P: Projection) {
    this.proj = {
      uProj: { value: P.rt.texture }, uProjPos: { value: new THREE.Vector3(0, PROJ_H, 0) }, uProjSize: { value: new THREE.Vector2(TW, TD) }, uProjGain: { value: 4.2 },
    };
    this.monitorCv = document.createElement('canvas'); this.monitorCv.width = 1020; this.monitorCv.height = 680;
    this.phoneCv = document.createElement('canvas'); this.phoneCv.width = 512; this.phoneCv.height = 1024;
    this.build();
  }

  /** a lit material that also receives the projector's picture */
  lit(o: { projGain?: number; emissiveMap?: THREE.Texture | null; floor?: number; color?: string | number; rough?: number; metal?: number; map?: THREE.Texture | null; emissive?: number; emissiveI?: number; transparent?: boolean; opacity?: number; flat?: boolean; side?: THREE.Side; noProj?: boolean }) {
    const m = new THREE.MeshStandardMaterial({
      color: o.color ?? 0xffffff, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, map: o.map ?? null, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.emissiveI ?? 1, emissiveMap: o.emissiveMap ?? null,
      transparent: o.transparent ?? false, opacity: o.opacity ?? 1, flatShading: o.flat ?? false, side: o.side ?? THREE.FrontSide,
    });
    if (!o.noProj) this.receive(m, o.floor ?? 0.0, o.projGain ?? 1.0);
    return m;
  }

  receive(m: THREE.MeshStandardMaterial, floor = 0, gain = 1) {
    const U = this.proj;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uProj = U.uProj!; sh.uniforms.uProjPos = U.uProjPos!; sh.uniforms.uProjSize = U.uProjSize!; sh.uniforms.uProjGain = U.uProjGain!;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform sampler2D uProj; uniform vec3 uProjPos; uniform vec2 uProjSize; uniform float uProjGain;')
        .replace('#include <opaque_fragment>', `
          {
            vec3 Q = uProjPos + (vWP - uProjPos) * (uProjPos.y / max(uProjPos.y - vWP.y, 0.05));
            vec2 puv = vec2(Q.x / uProjSize.x + 0.5, 0.5 - Q.z / uProjSize.y);
            float inside = step(0.0, puv.x) * step(puv.x, 1.0) * step(0.0, puv.y) * step(puv.y, 1.0);
            vec3 Lv = normalize(uProjPos - vWP);
            float ndl = max(dot(normalize(vWN), Lv), 0.0);
            vec3 pc = texture2D(uProj, puv).rgb * inside * (0.12 + 0.88 * ndl) * uProjGain;
            outgoingLight += mix(vec3(${floor.toFixed(3)}), diffuseColor.rgb, 0.5) * pc * ${(2.0 * gain).toFixed(3)};
          }
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'tbproj' + floor.toFixed(3) + '_' + gain.toFixed(3);
  }

  private box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, parent?: THREE.Object3D) {
    // a small bevel on every edge: sharp boxes catch no rim light and read as grey primitives in the close-ups
    const o = new THREE.Mesh(new RoundedBox(w, h, d, 3, Math.min(0.3, Math.min(w, h, d) * 0.22)), m); o.position.set(x, y, z); (parent ?? this.scene).add(o); return o;
  }

  build() {
    const S = this.scene;
    S.add(this.ambient, this.rim);
    this.rim.position.set(-30, 26, -24); this.rim.target.position.set(0, 0, 0); S.add(this.rim.target);
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xff7a2a, 0, 14, 2); l.position.set(0, 1.6, 0); S.add(l); this.fireLights.push(l); }

    // ---- the table and the printed board
    const wood = tex(paintTable()); wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(5, 4);
    this.table = new THREE.Mesh(new THREE.BoxGeometry(110, 2, 80), this.lit({ map: wood, color: 0xffffff, rough: 0.55, floor: 0.10 }));
    this.table.position.set(0, -1, 0); S.add(this.table);
    const bd = tex(paintBoard(), true, 16);
    this.board = new THREE.Mesh(new THREE.BoxGeometry(BW, 0.34, BD), [
      this.lit({ color: 0x0d1218, rough: 0.7, floor: 0.2 }), this.lit({ color: 0x0d1218, rough: 0.7, floor: 0.2 }), this.lit({ map: bd, color: 0xffffff, rough: 0.5, metal: 0.05, floor: 0.30, emissiveMap: bd, emissive: 0xffffff, emissiveI: 0.55 }),
      this.lit({ color: 0x0d1218, rough: 0.7, floor: 0.2 }), this.lit({ color: 0x0d1218, rough: 0.7, floor: 0.2 }), this.lit({ color: 0x0d1218, rough: 0.7, floor: 0.2 }),
    ]);
    this.board.position.set(0, 0.17, 0); S.add(this.board);
    // the white mat of the RPG mode: a sheet laid over everything, fades and slides in
    this.castleLight.position.set(9.0, 5.5, -1.2); this.scene.add(this.castleLight);
    this.mat = new THREE.Mesh(new THREE.BoxGeometry(TW + 0.4, 0.12, TD + 0.4), this.lit({ color: 0xdcdcdf, rough: 0.92, transparent: true, opacity: 1, floor: 0.35, projGain: 0.2 }));
    this.mat.position.set(0, 0.42, 0); this.mat.visible = false; S.add(this.mat);

    this.buildMinis();
    this.buildCastle();
    this.buildProjector();
    this.buildCameraRig();
    this.buildDevices();
    this.buildBeam();
  }

  // ------------------------------------------------------------------ miniatures
  private lathe(profile: [number, number][], m: THREE.Material) {
    return new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 28), m);
  }
  private blob(x: number, z: number, r: number, a = 0.55) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.365, z); m.renderOrder = 2; this.scene.add(m); this.shadows.push(m); return m;
  }
  private mini(color: number, x: number, z: number, scale = 1, kind = 0) {
    const g = new THREE.Group();
    const body = this.lit({ color, rough: 0.42 }), dark = this.lit({ color: 0x15181d, rough: 0.5 });
    const prof: [number, number][] = kind === 0
      ? [[0.001, 1.92], [0.2, 1.84], [0.27, 1.68], [0.24, 1.52], [0.14, 1.45], [0.2, 1.38], [0.3, 1.22], [0.34, 0.9], [0.4, 0.5], [0.48, 0.2]]
      : [[0.001, 1.5], [0.22, 1.44], [0.3, 1.26], [0.26, 1.1], [0.3, 0.9], [0.44, 0.45], [0.48, 0.2]];
    const fig = this.lathe(prof, body); fig.position.y = 0.0; g.add(fig);
    const base = this.lathe([[0.001, 0], [0.6, 0], [0.62, 0.05], [0.6, 0.14], [0.52, 0.2], [0.001, 0.2]], dark); g.add(base);
    g.position.set(x, 0.34, z); g.scale.setScalar(scale);
    this.scene.add(g); this.minis.push(g); this.blob(x, z, 0.95 * scale);
    return g;
  }
  private buildMinis() {
    this.mini(0xe8641c, -5.2, 2.1, 1, 0);
    this.mini(0x1fb3a6, 1.4, 3.3, 1, 1);
    this.mini(0xd8dde6, -11.2, 3.0, 1.05, 0);
    this.mini(0xe6b422, 8.0, 2.6, 0.95, 1);
    this.mini(0xb04fd0, 3.9, -4.2, 1, 0);
    // a dark creature in a corridor
    const cr = new THREE.Group(); const dm = this.lit({ color: 0x0b0d11, rough: 0.25, metal: 0.2 });
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.3, 14), dm); core.position.y = 1.35; cr.add(core);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU, sp = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.5, 8), dm);
      sp.position.set(Math.cos(a) * 0.55, 0.85, Math.sin(a) * 0.55); sp.rotation.z = -Math.cos(a) * 0.9; sp.rotation.x = Math.sin(a) * 0.9; cr.add(sp);
    }
    const eye = this.lit({ color: 0x300000, emissive: 0xff2a1a, emissiveI: 1.6, noProj: true });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), eye); e.position.set(s * 0.14, 2.0, 0.2); cr.add(e); }
    cr.position.set(-0.2, 0.34, -2.8); this.scene.add(cr); this.creature = cr; this.blob(-0.2, -2.8, 1.0, 0.6);
    // the fire token: a thick matte disc (dark, with a bone rim, so it reads as a silhouette against the flames and as a pale ring on the dark board) with a small mint crystal on top (the colour of "detected")
    const tk = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.3, 28), this.lit({ color: 0x3a120c, rough: 0.8, floor: 0.1 })); disc.position.y = 0.15; tk.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.07, 8, 28), this.lit({ color: 0xe8dcc4, rough: 0.5, floor: 0.3 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.3; tk.add(rim);
    const crys = new THREE.Mesh(new THREE.TetrahedronGeometry(0.42, 0), this.lit({ color: 0x9dffe0, rough: 0.3, emissive: 0x34e7a9, emissiveI: 0.6, flat: true }));
    crys.position.y = 0.78; crys.rotation.set(0.4, 0.5, 0); tk.add(crys);
    tk.position.set(-3.6, 0.34, 0.1); this.scene.add(tk); this.token = tk;
    this.blob(0, 0, 0.7, 0.5); // placeholder shadow for the token (moved by the plate)
  }

  // ------------------------------------------------------------------ the castle (RPG mode)
  private buildCastle() {
    const g = new THREE.Group();
    const wall = this.lit({ color: 0xe1d8c6, rough: 0.85, projGain: 0.28 }), roof = this.lit({ color: 0x5a6f8c, rough: 0.6, projGain: 0.3 }), dark = this.lit({ color: 0x2a2620, rough: 0.9, projGain: 0.3 });
    const W = 5.2, D = 4.4, T = 0.42, Hh = 1.3;
    for (const [w, d, x, z] of [[W, T, 0, -D / 2], [W, T, 0, D / 2], [T, D, -W / 2, 0], [T, D, W / 2, 0]] as [number, number, number, number][]) {
      this.box(w, Hh, d, wall, x, Hh / 2, z, g);
      const n = Math.round((w > d ? w : d) / 0.55);
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5; this.box(w > d ? 0.28 : T, 0.3, w > d ? T : 0.28, wall, x + (w > d ? u * w : 0), Hh + 0.15, z + (w > d ? 0 : u * d), g); }
    }
    this.box(1.0, 1.0, T + 0.05, dark, 0, 0.5, D / 2 + 0.02, g); // gate
    for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 3.0, 18), wall); tw.position.set(x, 1.5, z); g.add(tw);
      const rf = new THREE.Mesh(new THREE.ConeGeometry(1.08, 1.5, 18), roof); rf.position.set(x, 3.75, z); g.add(rf);
    }
    this.box(2.3, 3.5, 2.1, wall, 0, 1.75, -0.2, g);
    const kr = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.7, 4), roof); kr.position.set(0, 4.35, -0.2); kr.rotation.y = Math.PI / 4; g.add(kr);
    g.position.set(9.0, 0.45, -4.2); g.visible = false; this.scene.add(g); this.castle = g;
  }

  // ------------------------------------------------------------------ the projector, the beam, the dust
  private buildProjector() {
    const P = this.projector, white = this.lit({ color: 0xe6e3dc, rough: 0.5, noProj: true }), grey = this.lit({ color: 0x2b2f36, rough: 0.55, noProj: true });
    const dark = this.lit({ color: 0x101216, rough: 0.6, noProj: true }), mid = this.lit({ color: 0xb9b6ae, rough: 0.5, noProj: true });
    this.box(14, 4.4, 10.5, white, 0, 3.1, 0, P);
    this.box(13.4, 0.5, 10.0, mid, 0, 5.55, 0, P);
    for (let i = 0; i < 9; i++) this.box(0.28, 0.12, 6.5, dark, -5.6 + i * 1.4, 5.84, 0, P);
    this.box(13.2, 0.35, 9.7, grey, 0, 0.72, 0, P); // the underside plate
    for (const [x, z] of [[-5.8, -4.0], [5.8, -4.0], [-5.8, 4.0], [5.8, 4.0]]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.4, 14), dark); f.position.set(x, 0.35, z); P.add(f); }
    for (let i = 0; i < 12; i++) this.box(0.3, 0.1, 3.6, dark, -6.0 + i * 0.55, 0.52, -3.4, P); // vents on the underside
    for (let i = 0; i < 8; i++) this.box(0.35, 0.18, 3.6, dark, -6.4 + i * 0.7, 3.1, 5.3, P); // vents on the long side
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.2, 0.5, 32), dark); collar.position.set(0, 0.5, 0); P.add(collar);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.65, 1.5, 32), grey); barrel.position.set(0, -0.2, 0); P.add(barrel);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.14, 10, 40), this.lit({ color: 0xc8c8c0, rough: 0.3, metal: 0.7, noProj: true })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.95; P.add(ring);
    const glowMat = new THREE.MeshBasicMaterial({ toneMapped: false }); glowMat.color.setRGB(7.0, 6.3, 5.2);
    this.lensGlow = new THREE.Mesh(new THREE.CircleGeometry(2.0, 40), glowMat);
    this.lensGlow.rotation.x = Math.PI / 2; this.lensGlow.position.y = -0.98; P.add(this.lensGlow);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), new THREE.MeshBasicMaterial({ color: 0x34e7a9 })); led.position.set(5.5, 3.1, 5.3); P.add(led);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 40, 14), grey); rod.position.y = 26; P.add(rod);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.4, 20), grey); plate.position.y = 6.7; P.add(plate);
    P.position.set(0, PROJ_H + 1.0, 0); this.scene.add(P);
    this.anchors.lens = new THREE.Vector3(0, PROJ_H, 0);
    this.anchors.projector = new THREE.Vector3(0, PROJ_H + 4.0, 0);
  }

  private buildBeam() {
    // a pyramid from the lens to the lit rectangle
    const a = new THREE.Vector3(0, PROJ_H - 0.1, 0), hw = TW / 2, hd = TD / 2;
    const c = [new THREE.Vector3(-hw, 0.05, -hd), new THREE.Vector3(hw, 0.05, -hd), new THREE.Vector3(hw, 0.05, hd), new THREE.Vector3(-hw, 0.05, hd)];
    const pos: number[] = [];
    for (let i = 0; i < 4; i++) { const b = c[i]!, d = c[(i + 1) % 4]!; pos.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    this.beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uInt: { value: 1 }, uCore: { value: 0 }, uCol: { value: new THREE.Vector3(1.0, 0.92, 0.8) }, uH: { value: PROJ_H }, uCam: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */ `varying vec3 vWP; varying vec3 vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `${GLSL_COMMON}
        varying vec3 vWP; varying vec3 vN; uniform float uTime, uInt, uH, uCore; uniform vec3 uCol, uCam;
        void main() {
          float h = clamp(vWP.y / uH, 0.0, 1.0);
          vec3 V = normalize(uCam - vWP);
          float fres = pow(1.0 - abs(dot(normalize(vN), V)), 2.4);
          float haze = 0.5 + 0.5 * snoise(vec3(vWP.xz * 0.11, vWP.y * 0.07 - uTime * 0.05));
          float haze2 = 0.5 + 0.5 * snoise(vec3(vWP.xz * 0.35 + 7.0, vWP.y * 0.16 + uTime * 0.04));
          // the shell: bright at the grazing edges. the core (a narrower cone): brightest where the view ray is longest inside it, so the axis of the beam glows
          float wall = 0.060 + 0.20 * fres, core = 0.20 * pow(1.0 - fres, 1.6);
          float a = mix(wall, core, uCore) * (0.45 + 0.75 * haze + 0.35 * haze2) * (0.30 + 0.70 * h) * uInt;
          gl_FragColor = vec4(uCol * a, a);
        }`,
    });
    this.beam = new THREE.Mesh(g, this.beamMat); this.beam.frustumCulled = false; this.beam.renderOrder = 6; this.scene.add(this.beam);
    this.beamCoreMat = this.beamMat.clone(); this.beamCoreMat.uniforms = THREE.UniformsUtils.clone(this.beamMat.uniforms); this.beamCoreMat.uniforms.uCore!.value = 1;
    this.beamCore = new THREE.Mesh(g, this.beamCoreMat); this.beamCore.scale.set(0.5, 1, 0.5); this.beamCore.frustumCulled = false; this.beamCore.renderOrder = 6; this.scene.add(this.beamCore);
    // dust motes floating in the beam
    const n = 700, p = new Float32Array(n * 3), sd = new Float32Array(n);
    for (let i = 0; i < n; i++) { p[i * 3] = hash(i, 1) - 0.5; p[i * 3 + 1] = hash(i, 2); p[i * 3 + 2] = hash(i, 3) - 0.5; sd[i] = hash(i, 4); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(p, 3)); dg.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    this.dustMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: 1080 }, uInt: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uScale; attribute float aSeed; varying float vA;
        void main() {
          float H = ${PROJ_H.toFixed(1)};
          float yf = fract(position.y - uTime * (0.012 + 0.02 * aSeed));
          vec3 p;
          p.y = yf * H;
          float k = 1.0 - yf;
          p.x = (position.x * ${TW.toFixed(1)} + sin(uTime * 0.21 + aSeed * 40.0) * 0.8) * k;
          p.z = (position.z * ${TD.toFixed(1)} + cos(uTime * 0.17 + aSeed * 30.0) * 0.8) * k;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          gl_PointSize = clamp((0.05 + 0.10 * aSeed) * uScale * 1.3 / max(d, 0.5), 1.4, 8.0);
          vA = (0.25 + 0.75 * aSeed) * (0.55 + 0.45 * sin(uTime * (0.8 + aSeed * 2.0) + aSeed * 50.0)) * smoothstep(1.0, 7.0, d) * 0.7;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uInt; varying float vA;
        void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(vec3(1.0, 0.93, 0.82) * a * vA * 0.9 * uInt, a * vA); }`,
    });
    const dust = new THREE.Points(dg, this.dustMat); dust.frustumCulled = false; dust.renderOrder = 7; this.scene.add(dust);
  }

  // ------------------------------------------------------------------ the USB camera and the Pi on the projector's mount
  private buildCameraRig() {
    const R = this.camRig, grey = this.lit({ color: 0x4a515c, rough: 0.4, metal: 0.4, noProj: true }), edge = this.lit({ color: 0xd2d9e4, rough: 0.28, metal: 0.7, noProj: true });
    const black = this.lit({ color: 0x2a2e36, rough: 0.45, metal: 0.3, noProj: true });
    // a bracket arm along the projector's side, then the machine-vision camera hanging from it: body, a long lens barrel with a focus ring, glass
    this.box(0.7, 0.6, 9.5, edge, 0, 4.9, -2.0, R);
    this.box(3.3, 3.1, 3.7, grey, 0, 0, 0, R);
    this.box(3.4, 0.5, 3.8, black, 0, 1.6, 0, R);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.42, 3.2, 28), black); barrel.position.set(0, -3.0, 0); R.add(barrel);
    const ringM = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.7, 28), edge); ringM.position.set(0, -2.4, 0); R.add(ringM);
    const ringF = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.46, 0.5, 28), edge); ringF.position.set(0, -3.7, 0); R.add(ringF);
    const glassM = new THREE.MeshStandardMaterial({ color: 0x1c3550, roughness: 0.06, metalness: 0.6, emissive: 0x0a1a2c, emissiveIntensity: 1.0 });
    const glass = new THREE.Mesh(new THREE.CircleGeometry(1.12, 28), glassM); glass.rotation.x = Math.PI / 2; glass.position.y = -4.62; R.add(glass);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0x34e7a9 })); led.position.set(1.0, 0.9, 1.9); R.add(led);
    R.position.set(11.0, PROJ_H + 1.6, 5.6); this.scene.add(R);
    this.anchors.camera = new THREE.Vector3(11.0, PROJ_H - 1.2, 5.6);
    // the camera's field of view on the table: the pyramid's edges as thin glowing mint lines
    const a = new THREE.Vector3(11.0, PROJ_H - 3.0, 5.6), hw = 17, hd = 11.5, cz = 0;
    const c = [new THREE.Vector3(-hw, 0.1, cz - hd), new THREE.Vector3(hw, 0.1, cz - hd), new THREE.Vector3(hw, 0.1, cz + hd), new THREE.Vector3(-hw, 0.1, cz + hd)];
    const edge2 = (p: THREE.Vector3, q: THREE.Vector3) => { const d = q.clone().sub(p), L = d.length(), m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, L, 6, 1, true), this.camFrustumMat); m.position.copy(p).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; };
    this.camFrustum = new THREE.Group();
    for (let i = 0; i < 4; i++) { this.camFrustum.add(edge2(a, c[i]!)); this.camFrustum.add(edge2(c[i]!, c[(i + 1) % 4]!)); }
    this.camFrustum.renderOrder = 5; this.scene.add(this.camFrustum);
    this.rigLight = new THREE.PointLight(0xcfe0ff, 120, 52, 1.5); this.rigLight.position.set(22, 44, 24); this.scene.add(this.rigLight);
    // the Raspberry Pi on the same mount
    const green = this.lit({ color: 0x1c7a45, rough: 0.5, noProj: true, emissive: 0x0e5a2c, emissiveI: 1.2 }), chip = this.lit({ color: 0x0b0c0e, rough: 0.3, noProj: true }), silver = this.lit({ color: 0xc9ced6, rough: 0.25, metal: 0.8, noProj: true });
    this.box(5.6, 0.35, 3.6, green, 0, 0, 0, this.pi);
    this.box(1.5, 0.28, 1.5, silver, 0.6, 0.3, 0, this.pi); this.box(0.9, 0.22, 0.9, chip, -1.2, 0.28, 0.3, this.pi);
    for (let i = 0; i < 3; i++) this.box(1.2, 1.0, 1.35, silver, 2.2, 0.62, -1.2 + i * 1.25, this.pi);
    this.box(0.7, 0.3, 1.4, silver, -1.9, 0.3, -1.4, this.pi);
    // two status LEDs that bloom, and a little light so the board reads in the wide shots
    const ledG = new THREE.MeshBasicMaterial({ toneMapped: false }), ledA = new THREE.MeshBasicMaterial({ toneMapped: false }); ledG.color.setRGB(0.5, 5.0, 1.4); ledA.color.setRGB(5.0, 2.6, 0.3);
    this.box(0.34, 0.2, 0.34, ledG, -2.3, 0.3, 1.3, this.pi); this.box(0.34, 0.2, 0.34, ledA, -1.8, 0.3, 1.3, this.pi);
    this.piLight = new THREE.PointLight(0x9dffc0, 14, 18, 1.6); this.piLight.position.set(-9.6, PROJ_H + 7.0, 3.5); this.scene.add(this.piLight);
    this.pi.position.set(-9.6, PROJ_H + 3.6, 1.0); this.pi.rotation.y = 0.35; this.pi.scale.setScalar(1.3); this.scene.add(this.pi);
    this.anchors.pi = new THREE.Vector3(-9.6, PROJ_H + 3.8, 1.0);
    // a slim cable from the Pi down into the projector
    const cab = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-9.6, PROJ_H + 3.3, 1.0), new THREE.Vector3(-8.4, PROJ_H + 1.2, 2.2), new THREE.Vector3(-5.0, PROJ_H + 2.6, 3.6), new THREE.Vector3(-3.4, PROJ_H + 3.6, 4.0)]), 24, 0.1, 6), grey);
    this.scene.add(cab);
  }

  // ------------------------------------------------------------------ PC, monitor, phone and the stream between PC and Pi
  private buildDevices() {
    const dark = this.lit({ color: 0x2a313c, rough: 0.5, metal: 0.15, noProj: true }), glass = this.lit({ color: 0x0b1017, rough: 0.12, metal: 0.5, noProj: true });
    // PC tower on the left of the table
    this.box(8, 17, 17, dark, 0, 8.5, 0, this.pc);
    this.pcLed = this.box(0.15, 15, 0.7, new THREE.MeshBasicMaterial({ color: 0x34e7a9 }), 4.1, 8.5, 5.5, this.pc);
    const pnl = this.box(0.12, 14, 14, glass, 4.06, 8.5, -1.0, this.pc); void pnl;
    this.pc.position.set(-40, 0, -14); this.pc.rotation.y = 0.45; this.scene.add(this.pc);
    this.anchors.pc = new THREE.Vector3(-40, 14, -14);
    // monitor next to it (dashboard on it, later the output view)
    this.monitorTex = tex(this.monitorCv, true, 4); this.monitorTex.generateMipmaps = false; this.monitorTex.minFilter = THREE.LinearFilter;
    this.box(22, 15, 0.9, dark, 0, 8.6, 0, this.monitor);
    this.monitorScr = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 13.6), new THREE.MeshBasicMaterial({ map: this.monitorTex, toneMapped: false })); this.monitorScr.position.set(0, 8.6, 0.47); this.monitor.add(this.monitorScr);
    this.box(3, 4, 2, dark, 0, 2, -0.2, this.monitor); this.box(12, 0.5, 6, dark, 0, 0.25, -0.2, this.monitor);
    this.monitor.position.set(-34, 0, -26); this.monitor.rotation.y = 0.5; this.scene.add(this.monitor);
    this.anchors.monitor = new THREE.Vector3(-34, 9, -26);
    // phone, standing at the table's front edge
    this.phoneTex = tex(this.phoneCv, true, 4); this.phoneTex.generateMipmaps = false; this.phoneTex.minFilter = THREE.LinearFilter;
    this.box(3.3, 6.7, 0.4, dark, 0, 0, 0, this.phone);
    const ps = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 6.3), new THREE.MeshBasicMaterial({ map: this.phoneTex, toneMapped: false })); ps.position.z = 0.21; this.phone.add(ps);
    this.phone.position.set(16.5, 3.4, 15.5); this.phone.rotation.set(-0.5, -0.35, 0.05); this.scene.add(this.phone);
    this.anchors.phone = new THREE.Vector3(16.5, 4, 15.5);
    // the stream: a thin tube from the PC to the Pi with pulses running along it
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-36.2, 9, -9), new THREE.Vector3(-30, 14, -3), new THREE.Vector3(-20, 30, 0), new THREE.Vector3(-12, 42, 1.5), new THREE.Vector3(-9.6, PROJ_H + 3.4, 1.0)]);
    this.streamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uInt: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uTime, uInt;
        void main() { float u = vUv.x; float pu = fract(u * 14.0 - uTime * 1.6); float p = smoothstep(0.0, 0.08, pu) * (1.0 - smoothstep(0.08, 0.45, pu)); float a = (0.10 + 1.6 * p) * uInt * smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.96, 1.0, u)); gl_FragColor = vec4(vec3(0.2, 1.0, 0.7) * a, a); }`,
    });
    this.stream = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.16, 8), this.streamMat); this.stream.frustumCulled = false; this.stream.renderOrder = 8; this.scene.add(this.stream);
    this.pcLight = new THREE.PointLight(0xa8c8ff, 0, 70, 1.6); this.pcLight.position.set(-28, 22, -2); this.scene.add(this.pcLight);
    // a cool rim light from behind and above: the tower and the monitor get edges instead of vanishing into the dark
    const devRim = new THREE.PointLight(0xa8c8ff, 40, 80, 1.5); devRim.position.set(-44, 32, -26); this.scene.add(devRim);
    // three damage cubes (the camera recognises them): small red cubes, hidden until the plate drops them
    const redM = this.lit({ color: 0xc8301e, rough: 0.35, emissive: 0x401008, emissiveI: 0.6 });
    for (let i = 0; i < 3; i++) { const cb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), redM); cb.position.set(7.6 + i * 0.7, 0.57, 0.4 + (i % 2) * 0.6); cb.rotation.y = 0.4 + i; cb.visible = false; this.cubes.add(cb); }
    this.scene.add(this.cubes);
  }

  /** per-frame uniforms (continuous time, not frame-snapped) */
  tick(t: number, cam: THREE.Camera) {
    this.beamMat.uniforms.uTime!.value = t; this.beamMat.uniforms.uCam!.value.copy(cam.position);
    this.beamCoreMat.uniforms.uTime!.value = t; this.beamCoreMat.uniforms.uCam!.value.copy(cam.position);
    this.dustMat.uniforms.uTime!.value = t; this.streamMat.uniforms.uTime!.value = t;
  }
}
