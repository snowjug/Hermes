// The star wheel as a physical object (three.js): a brass base plate, a turning year ring, a paper chart disc with thickness, the brass arm that carries the pole marker and inks the
// precession circle, a hub, a dimension line, a rubber stamp decal, a desk under a warm spot lamp (soft shadow), and dust in the beam. Every transform is set from time by update*();
// nothing here keeps state between frames. World units: the chart rim (55 degrees from the pole) has radius CHART_R = 0.9; +Y is up, the chart's "up" (RA 18h) is -Z, the camera looks from +Z.
import * as THREE from 'three';
import { F, font } from '@engine/type';
import { HEX } from '@engine/palette';
import { TAU, mulberry32 } from '@engine/util';
import { CHART_R, DEG, PERIOD, UNIT, eclipticPole, pole, polePos, project, radec, type V3 } from '@ep/model';
import { drawChart, drawRing, RING_IN, RING_OUT, type Chart } from '@ep/chart';

export const Y_PLATE = 0.075, Y_PAPER = 0.1, Y_RING = 0.135, PAPER_R = 1.0, EYE_H = 0.018;
const col = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const tex = (c: HTMLCanvasElement, srgb: boolean, aniso: number, mip = true) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};

/** a flat ribbon along a chart-plane polyline, with per-vertex colour and alpha (so a trail can fade); draw ranges pick the part that is visible */
class Ribbon {
  mesh: THREE.Mesh;
  geo = new THREE.BufferGeometry();
  col: Float32Array;
  constructor(public pts: [number, number][], public half: number, public y: number, mat: THREE.Material, public closed = false) {
    const n = pts.length, pos = new Float32Array(n * 2 * 3), idx: number[] = [];
    this.col = new Float32Array(n * 2 * 4);
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!;
      let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const nx = -ty, ny = tx, [x, y] = pts[i]!;
      // chart (x, y up) -> world (x, y, -y)
      pos.set([x + nx * half, this.y, -(y + ny * half), x - nx * half, this.y, -(y - ny * half)], i * 6);
      if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 2;
  }
  /** colour every vertex (r,g,b linear, alpha from fn(i/(n-1))) and show segments [i0, i1) */
  paint(rgb: [number, number, number], alpha: (u: number) => number, i0: number, i1: number) {
    const n = this.pts.length;
    for (let i = 0; i < n; i++) { const a = alpha(i / (n - 1)); for (let k = 0; k < 2; k++) this.col.set([rgb[0], rgb[1], rgb[2], a], (i * 2 + k) * 4); }
    (this.geo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    const a = Math.max(0, Math.min(n - 1, Math.floor(i0))), b = Math.max(a, Math.min(n - 1, Math.ceil(i1)));
    this.geo.setDrawRange(a * 6, (b - a) * 6);
  }
}

export interface CamPose { az: number; el: number; dist: number; target: [number, number, number]; fov: number; roll: number; shift: number }

export class Wheel {
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  W: number; H: number;
  arm = new THREE.Group();
  eye = new THREE.Group();
  ring = new THREE.Group();
  ink!: Ribbon; glint!: Ribbon; glintCore!: Ribbon; guide!: Ribbon;
  dim = new THREE.Group();
  dimMat!: THREE.MeshStandardMaterial;
  dimHotMat!: THREE.MeshBasicMaterial;
  stamp!: THREE.Mesh;
  stampShadow!: THREE.Mesh;
  sweep!: THREE.Mesh;
  lamp!: THREE.SpotLight;
  dust!: THREE.Points;
  dustBase: Float32Array = new Float32Array(0);
  paperMat!: THREE.MeshLambertMaterial;
  brass!: THREE.MeshStandardMaterial;
  halo!: THREE.Mesh;
  polGlow!: THREE.Mesh;
  readonly pivot: [number, number] = eclipticPole();
  private bar!: THREE.Mesh;
  /** shared depth-of-field uniforms: the textures of the paper, ring and desk are sampled with a LOD bias that grows with the distance (in view depth) from the focus plane */
  dofU = { uFocus: { value: 5 }, uDof: { value: 0 } };
  private dofify(mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uFocus = this.dofU.uFocus; sh.uniforms.uDof = this.dofU.uDof;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uFocus;\nuniform float uDof;')
        .replace('#include <map_fragment>', `
          #ifdef USE_MAP
            float dofBias = clamp((abs(vViewPosition.z - uFocus) / max(uFocus, 0.5) - 0.06) * 26.0 * uDof, 0.0, 5.0);
            vec4 sampledDiffuseColor = texture2D( map, vMapUv, dofBias );
            diffuseColor *= sampledDiffuseColor;
          #endif`);
    };
    mat.customProgramCacheKey = () => 'dof';
  }

  constructor(renderer: THREE.WebGLRenderer, chart: Chart, W: number, H: number, opt: { chartN?: number } = {}) {
    this.W = W; this.H = H;
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(36, W / H, 0.05, 80);
    const s = this.scene;
    const env = this.makeEnv(renderer);

    // ---- materials (each carries its own environment map so envMapIntensity applies)
    this.brass = new THREE.MeshStandardMaterial({ color: col('#D4B56E'), metalness: 1, roughness: 0.38, envMap: env, envMapIntensity: 0.9 });
    const brassDark = new THREE.MeshStandardMaterial({ color: col('#9C7C3A'), metalness: 1, roughness: 0.5, envMap: env, envMapIntensity: 1 });
    const lacquer = new THREE.MeshPhysicalMaterial({ color: col(HEX.signal), metalness: 0.15, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, emissive: col(HEX.signal, 0.18), envMap: env, envMapIntensity: 0.8 });

    // ---- the desk: a dark navy blotter with a soft grain, lit by an analytic lamp pool and a soft contact shadow of the wheel (a cheap shader: the desk is half the pixels of a wide shot)
    {
      const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!;
      g.fillStyle = '#7a7f93'; g.fillRect(0, 0, 512, 512);
      const r = mulberry32(3);
      for (let i = 0; i < 14000; i++) { const v = 100 + r() * 90; g.fillStyle = `rgba(${v},${v},${v + 10},0.16)`; g.fillRect(r() * 512, r() * 512, 1 + r() * 2.2, 1 + r() * 2.2); }
      const t = tex(c, true, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      const deskMat = new THREE.ShaderMaterial({
        uniforms: { tGrain: { value: t }, uFocus: this.dofU.uFocus, uDof: this.dofU.uDof },
        vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vV; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 v = viewMatrix * w; vV = v.xyz; gl_Position = projectionMatrix * v; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW; varying vec3 vV; uniform sampler2D tGrain; uniform float uFocus; uniform float uDof;
          void main() {
            vec2 p = vW.xz - vec2(0.12, -0.1);
            float pool = exp(-dot(p, p) / 5.0);                                   // the lamp's pool: a tighter, warmer pool around the wheel
            vec2 sp = p - vec2(0.26, -0.2);                                       // the wheel's shadow falls away from the lamp
            float sh = 0.42 + 0.58 * smoothstep(1.28, 2.1, length(sp));
            float contact = 0.42 + 0.58 * smoothstep(1.34, 1.7, length(vW.xz));    // a soft contact shadow at the plate's foot: the wheel sits on the desk, it does not float
            float bias = clamp((abs(-vV.z - uFocus) / max(uFocus, 0.5) - 0.06) * 26.0 * uDof, 0.0, 5.0);
            vec3 grain = texture2D(tGrain, vW.xz * 0.7, bias).rgb;
            vec3 navy = vec3(0.013, 0.021, 0.066);                                // linear navy (the palette's ink2)
            vec3 warm = vec3(1.0, 0.84, 0.62);
            vec3 col = navy * grain * 2.0 * (0.30 + 1.5 * pool * sh) * contact * mix(vec3(1.0), warm, 0.6 * pool);
            col += vec3(0.002, 0.003, 0.008);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const desk = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), deskMat);
      desk.rotation.x = -Math.PI / 2; s.add(desk);
    }

    // ---- base plate (brass, lathed with a bevel and a step)
    {
      const prof = [[0, 0], [1.34, 0], [1.345, 0.012], [1.33, 0.03], [1.31, Y_PLATE - 0.004], [1.29, Y_PLATE], [0, Y_PLATE]].map(([x, y]) => new THREE.Vector2(x, y));
      const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 160), this.brass);
      m.castShadow = true; m.receiveShadow = true; s.add(m);
      // concentric turned grooves on the plate's face (a thin dark ring pattern)
      for (const [r0, r1, k] of [[1.235, 1.255, 0.5], [1.275, 1.283, 0.35]] as [number, number, number][]) {
        const rg = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 160), new THREE.MeshStandardMaterial({ color: col('#3a2a0c'), metalness: 0.6, roughness: 0.6, transparent: true, opacity: k }));
        rg.rotation.x = -Math.PI / 2; rg.position.y = Y_PLATE + 0.0006; s.add(rg);
      }
    }

    // ---- the paper disc: a chart face and a side of stacked cream paper
    {
      const N = opt.chartN ?? 4096;
      this.paperMat = new THREE.MeshLambertMaterial({ map: tex(drawChart(chart, N), true, aniso) }); this.dofify(this.paperMat);
      const top = new THREE.Mesh(new THREE.CircleGeometry(PAPER_R, 192), this.paperMat);
      top.rotation.x = -Math.PI / 2; top.position.y = Y_PAPER; top.receiveShadow = true; top.castShadow = true; s.add(top);
      const edge = new THREE.Mesh(new THREE.CylinderGeometry(PAPER_R, PAPER_R, Y_PAPER - Y_PLATE, 192, 1, true), new THREE.MeshLambertMaterial({ color: col('#CDBE9B') }));
      edge.position.y = (Y_PAPER + Y_PLATE) / 2; edge.castShadow = true; edge.receiveShadow = true; s.add(edge);
    }

    // ---- the year ring: engraved brass, turns with the years
    {
      const r = drawRing(2048);
      const m = new THREE.MeshStandardMaterial({ map: tex(r.map, true, aniso), bumpMap: tex(r.bump, false, aniso), bumpScale: 1.0, color: 0xffffff, metalness: 0.8, roughness: 0.46, envMap: env, envMapIntensity: 0.8 }); this.dofify(m);
      const top = new THREE.Mesh(new THREE.RingGeometry(RING_IN, RING_OUT, 192, 1), m);
      top.rotation.x = -Math.PI / 2; top.position.y = Y_RING; top.receiveShadow = true; top.castShadow = true;
      const outer = new THREE.Mesh(new THREE.CylinderGeometry(RING_OUT, RING_OUT, Y_RING - Y_PLATE, 192, 1, true), this.brass);
      outer.position.y = (Y_RING + Y_PLATE) / 2; outer.castShadow = true;
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(RING_IN, RING_IN, Y_RING - Y_PLATE, 192, 1, true), new THREE.MeshStandardMaterial({ color: col('#9C7C3A'), metalness: 1, roughness: 0.55, envMap: env, envMapIntensity: 0.8, side: THREE.BackSide }));
      inner.position.y = (Y_RING + Y_PLATE) / 2; inner.receiveShadow = true;
      this.ring.add(top, outer, inner); s.add(this.ring);
      // the index: a small fixed vermilion wedge flat on the plate, pointing at the ring's numbers at the front
      const sh = new THREE.Shape(); sh.moveTo(-0.04, 0); sh.lineTo(0.04, 0); sh.lineTo(0, 0.095); sh.closePath();
      const idx = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }), lacquer);
      idx.rotation.x = -Math.PI / 2; idx.position.set(0, Y_PLATE + 0.004, RING_OUT + 0.112); idx.castShadow = true; s.add(idx);
    }

    // ---- ink: the precession circle (a ribbon around one full turn), the comet glint, and the pen's ink trail
    {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 720; i++) pts.push(polePos((i / 720) * PERIOD));
      const mk = (half: number, y: number, mat: THREE.Material) => new Ribbon(pts, half, y, mat);
      const inkMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.55, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      this.ink = mk(0.0075, Y_PAPER + 0.0012, inkMat);
      const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      // the comet: a dark brass core (normal blending: additive light alone washes out on cream paper) under a white-hot additive head and tail
      const coreMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      this.glintCore = mk(0.009, Y_PAPER + 0.0022, coreMat);
      this.glint = mk(0.02, Y_PAPER + 0.0025, glowMat);
      this.glint.mesh.renderOrder = 3;
      this.guide = mk(0.0055, Y_PAPER + 0.0016, glowMat);
      s.add(this.ink.mesh, this.glintCore.mesh, this.glint.mesh, this.guide.mesh);
    }

    // ---- the arm: a brass bar from the hub (the ecliptic pole) to the eye (the pole of date); its length is set each frame
    {
      const geo = new THREE.BoxGeometry(1, 0.014, 0.02); geo.translate(0.5, 0, 0);
      this.bar = new THREE.Mesh(geo, this.brass); this.bar.castShadow = true; this.bar.receiveShadow = true; this.arm.add(this.bar);
      const hub = new THREE.Group();
      const lathe = new THREE.LatheGeometry([[0, 0], [0.046, 0], [0.046, 0.02], [0.04, 0.03], [0.026, 0.042], [0.01, 0.05], [0, 0.0515]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
      const hm = new THREE.Mesh(lathe, this.brass); hm.castShadow = true; hub.add(hm);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.004, 0.006), brassDark); slot.position.y = 0.052; slot.rotation.y = 0.6; hub.add(slot);
      hub.position.set(this.pivot[0], Y_PAPER, -this.pivot[1]); s.add(hub);
      this.arm.position.set(this.pivot[0], Y_PAPER + 0.046, -this.pivot[1]); s.add(this.arm);
      // the eye: a lacquered vermilion ring on a brass collar (big enough to be the hero next to the plates: 0.062 ring, 0.073 collar)
      const tor = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.011, 20, 64), lacquer); tor.rotation.x = Math.PI / 2; tor.castShadow = true; this.eye.add(tor);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.0058, 12, 64), this.brass); collar.rotation.x = Math.PI / 2; collar.position.y = -0.004; collar.castShadow = true; this.eye.add(collar);
      this.eye.position.y = Y_PAPER + EYE_H; s.add(this.eye);
      // a soft vermilion glow on the paper around the eye (the marker is the focus: it carries a little light); hollow at the centre, so whatever the ring encloses (Polaris) stays readable
      const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gg = gc.getContext('2d')!;
      const rg = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
      rg.addColorStop(0, 'rgba(255,150,100,0.12)'); rg.addColorStop(0.2, 'rgba(255,140,90,0.22)'); rg.addColorStop(0.33, 'rgba(255,110,60,0.62)'); rg.addColorStop(0.55, 'rgba(255,90,50,0.24)'); rg.addColorStop(1, 'rgba(255,60,30,0)');
      gg.fillStyle = rg; gg.fillRect(0, 0, 128, 128);
      this.halo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: tex(gc, true, 1, false), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = Y_PAPER + 0.003; this.halo.renderOrder = 4; s.add(this.halo);
      // Polaris keeps a glint of its own (a warm ring of light and eight fine spikes, clear of the star's body) that keeps shining once the eye has left it
      const pc = document.createElement('canvas'); pc.width = pc.height = 128; const pg = pc.getContext('2d')!;
      const pr = pg.createRadialGradient(64, 64, 0, 64, 64, 64);
      pr.addColorStop(0, 'rgba(255,225,150,0)'); pr.addColorStop(0.26, 'rgba(255,215,140,0)'); pr.addColorStop(0.34, 'rgba(255,200,110,0.55)'); pr.addColorStop(0.5, 'rgba(255,180,90,0.18)'); pr.addColorStop(1, 'rgba(255,160,60,0)');
      pg.fillStyle = pr; pg.fillRect(0, 0, 128, 128);
      pg.save(); pg.translate(64, 64);
      for (let k = 0; k < 8; k++) {
        pg.save(); pg.rotate((k * Math.PI) / 4);
        const L = k % 2 ? 40 : 63, gr = pg.createLinearGradient(17, 0, L, 0); gr.addColorStop(0, 'rgba(255,236,190,0.75)'); gr.addColorStop(1, 'rgba(255,220,150,0)');
        pg.fillStyle = gr; pg.beginPath(); pg.moveTo(17, -1.8); pg.lineTo(L, 0); pg.lineTo(17, 1.8); pg.closePath(); pg.fill(); pg.restore();
      }
      pg.restore();
      this.polGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: tex(pc, true, 1, false), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      this.polGlow.rotation.x = -Math.PI / 2; this.polGlow.renderOrder = 4; s.add(this.polGlow);
    }

    // ---- the dimension (drafting style): a line parallel to the measured one with extension lines and end caps; every part is a thin box set by seg()
    // (wine, not the figures' navy, and heavier: the payoff graphic must not read as one more constellation line); a brass overlay runs along it on "47"
    {
      this.dimMat = new THREE.MeshStandardMaterial({ color: col(HEX.blood), roughness: 0.6, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const box = (name: string, w: number, mat: THREE.Material = this.dimMat) => { const g = new THREE.BoxGeometry(1, 0.0008, w); g.translate(0.5, 0, 0); const m = new THREE.Mesh(g, mat); m.name = name; return m; };
      this.dim.add(box('line', 0.0105), box('e0', 0.0048), box('e1', 0.0048), box('c0', 0.0105), box('c1', 0.0105));
      this.dimHotMat = new THREE.MeshBasicMaterial({ color: col(HEX.ember, 1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      this.dim.add(box('hot', 0.026, this.dimHotMat));
      this.dim.position.y = Y_PAPER + 0.0025; this.dim.visible = false; s.add(this.dim);
    }

    // ---- a scanning sweep over the stars on "the stars": the ink behind the line (stars, figures, names) lights up amber and cools back, so the sweep reads the chart
    {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uAlpha: { value: 0 }, uW: { value: 0.0189 }, uMap: { value: this.paperMat.map } },
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
        vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; uniform float uA; uniform float uAlpha; uniform float uW; uniform sampler2D uMap;
          void main() {
            float ang = atan(vP.x, vP.y);                       // 0 at the chart's top, growing clockwise
            float d = mod(uA - ang, 6.2831853);                 // how far behind the head of the sweep
            float s = d > 3.1415927 ? d - 6.2831853 : d;        // signed: > 0 behind the head
            float w = max(uW, 0.0189);                          // uW grows with the sweep's speed: the soft front hides the stepped sub-frame copies
            float line = (0.0189 / w) * exp(-s * s / (2.0 * w * w));
            float lead = max(0.06, 4.0 * w);
            float lit = smoothstep(-0.5 * lead, 0.5 * lead, s) * exp(-max(s, 0.0) * 1.7) * step(s, 3.2);
            vec2 uv = vP * 0.5 + 0.5;                           // the chart texture covers the paper disc (radius 1)
            float lum = dot(texture2D(uMap, uv).rgb, vec3(0.3, 0.59, 0.11));
            float ink = 1.0 - smoothstep(0.03, 0.22, lum);
            float soft = 1.0 - smoothstep(0.3, 0.55, dot(texture2D(uMap, uv, 3.0).rgb, vec3(0.3, 0.59, 0.11)));
            float edge = 1.0 - smoothstep(0.88, 0.9, length(vP));
            float a = clamp(lit * (0.97 * ink + 0.4 * soft) + 0.22 * line + 0.05 * lit, 0.0, 1.0) * edge * uAlpha;
            gl_FragColor = vec4(0.95, 0.42, 0.06, a);
          }`,
      });
      this.sweep = new THREE.Mesh(new THREE.CircleGeometry(CHART_R, 160), mat);
      this.sweep.rotation.x = -Math.PI / 2; this.sweep.position.y = Y_PAPER + 0.0042; this.sweep.renderOrder = 3; this.sweep.visible = false; s.add(this.sweep);
    }

    // ---- the rubber stamp: an ink impression on the paper (a textured plane that comes down from above), with a shadow decal
    {
      const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 512; const g = sc.getContext('2d')!;
      this.drawStamp(g, 1024, 512);
      const m = new THREE.MeshBasicMaterial({ map: tex(sc, true, aniso), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
      this.stamp = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.41), m); this.stamp.rotation.x = -Math.PI / 2; this.stamp.renderOrder = 6; this.stamp.visible = false; s.add(this.stamp);
      const shc = document.createElement('canvas'); shc.width = shc.height = 64; const sg = shc.getContext('2d')!;
      const gr = sg.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64);
      this.stampShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshBasicMaterial({ map: tex(shc, true, 1, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      this.stampShadow.rotation.x = -Math.PI / 2; this.stampShadow.visible = false; this.stampShadow.renderOrder = 5; s.add(this.stampShadow);
    }

    // ---- lights: the lamp (a warm spot with a soft shadow), a cool fill from the right, a low rim from behind
    {
      const L = new THREE.SpotLight(col('#FFEBD0'), 98, 0, 0.5, 1, 2);
      L.position.set(-2.4, 4.3, 2.3); L.target.position.set(0.1, 0.1, -0.1);
      L.castShadow = true; L.shadow.mapSize.set(1536, 1536); L.shadow.bias = -0.00025; L.shadow.normalBias = 0.004; L.shadow.radius = 4; L.shadow.camera.near = 2; L.shadow.camera.far = 11;
      s.add(L, L.target); this.lamp = L;
      const fill = new THREE.DirectionalLight(col('#7C95E8'), 0.6); fill.position.set(4, 2.2, 1); s.add(fill);
      const rim = new THREE.DirectionalLight(col('#FFB070'), 0.7); rim.position.set(1.5, 1.6, -4); s.add(rim);
      s.add(new THREE.HemisphereLight(col('#4A66C8'), col('#171A2C'), 0.55));
    }

    // ---- dust in the lamp's beam
    {
      const n = 150, rnd = mulberry32(21), pos = new Float32Array(n * 3), base = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { base.set([(rnd() - 0.5) * 8, 0.3 + rnd() * 3.6, (rnd() - 0.5) * 8 - 0.5, 1 + Math.floor(rnd() * 2)], i * 4); pos.set([base[i * 4]!, base[i * 4 + 1]!, base[i * 4 + 2]!], i * 3); }
      this.dustBase = base;
      const dc = document.createElement('canvas'); dc.width = dc.height = 64; const dg = dc.getContext('2d')!;
      const rg = dg.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,225,170,1)'); rg.addColorStop(0.4, 'rgba(255,200,140,0.35)'); rg.addColorStop(1, 'rgba(255,190,120,0)');
      dg.fillStyle = rg; dg.fillRect(0, 0, 64, 64);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex(dc, true, 1, false), size: 0.05, sizeAttenuation: true, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, color: col('#FFE2B0') }));
      this.dust.frustumCulled = false; s.add(this.dust);
    }
  }

  private makeEnv(renderer: THREE.WebGLRenderer) {
    const e = new THREE.Scene();
    e.add(new THREE.Mesh(new THREE.SphereGeometry(12, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.01, 0.014, 0.035), side: THREE.BackSide })));
    const panel = (w: number, h: number, p: [number, number, number], c: [number, number, number]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0], c[1], c[2]), side: THREE.DoubleSide }));
      m.position.set(...p); m.lookAt(0, 0, 0); e.add(m);
    };
    panel(6, 3.2, [-5, 7, 4], [2.0, 1.4, 0.7]);     // the lamp: a big warm softbox up and to the left
    panel(1.2, 6, [7, 3, -2], [0.45, 0.7, 1.5]);    // a cool strip on the right
    panel(8, 1.6, [0, 2.5, -8], [0.7, 0.5, 0.3]);   // a dim warm bounce behind
    panel(5, 1.4, [3, 1.2, 6], [0.35, 0.3, 0.26]);  // a faint card in front
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromScene(e, 0.03);
    pm.dispose();
    return rt.texture;
  }

  /** the rubber stamp's impression: a double-ruled box with THE CATCH, drawn rough like ink on rubber */
  private drawStamp(g: CanvasRenderingContext2D, w: number, h: number) {
    const ink = HEX.signal;
    g.clearRect(0, 0, w, h);
    g.strokeStyle = ink; g.fillStyle = ink; g.lineJoin = 'round';
    g.lineWidth = 16; g.beginPath(); g.roundRect(30, 30, w - 60, h - 60, 26); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.roundRect(60, 60, w - 120, h - 120, 14); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const fam = F.archivo(125, 900);
    g.font = font(fam, 168);
    const size = Math.min(168, (168 * (w - 230)) / g.measureText('THE CATCH').width);
    g.font = font(fam, size);
    g.fillText('THE CATCH', w / 2, h / 2 + size * 0.34);
    const fam2 = F.mono(700);
    g.font = font(fam2, 38); const s2 = 'STELLARIUM GUIDE · APPENDIX F.1';
    const sz2 = Math.min(38, (38 * (w - 230)) / g.measureText(s2).width);
    g.font = font(fam2, sz2); g.fillText(s2, w / 2, h - 92);
    // ink breakup: erase speckles and scratches
    g.globalCompositeOperation = 'destination-out';
    const r = mulberry32(5);
    for (let i = 0; i < 2400; i++) { g.globalAlpha = 0.25 + r() * 0.75; const s = 1 + r() * 3.4; g.fillRect(r() * w, r() * h, s, s * (0.5 + r())); }
    for (let i = 0; i < 26; i++) { g.globalAlpha = 0.5; g.lineWidth = 1 + r() * 2; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 120, y + (r() - 0.5) * 40); g.stroke(); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ per-frame setters
  setCamera(p: CamPose) {
    const c = this.camera;
    c.fov = p.fov; c.aspect = this.W / this.H;
    const ce = Math.cos(p.el), se = Math.sin(p.el);
    c.position.set(p.target[0] + p.dist * Math.sin(p.az) * ce, p.target[1] + p.dist * se, p.target[2] + p.dist * Math.cos(p.az) * ce);
    c.up.set(0, 1, 0); c.lookAt(p.target[0], p.target[1], p.target[2]);
    if (p.roll) c.rotateZ(p.roll);
    // the content's centre sits at x = 482, not 540: a lens shift (px)
    c.setViewOffset(this.W, this.H, p.shift, 0, this.W, this.H);
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  }

  /** world point (x, y, z) -> logical screen px of the output (y down) */
  toScreen(x: number, y: number, z: number): [number, number, number] {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return [(v.x * 0.5 + 0.5) * this.W, (1 - (v.y * 0.5 + 0.5)) * this.H, v.z];
  }
  /** a chart point (x, y up) on the paper */
  chartToScreen(x: number, y: number, h = 0): [number, number, number] { return this.toScreen(x, Y_PAPER + h, -y); }

  /** the arm and the eye at the pole of date `years` after the epoch (+ `off`, a small chart-plane offset: the eye sits on Polaris, not on the model's pole, while the hook and the landing show "today's pole star"); the ink trail covers [tail, head] years; `glow` scales the marker's light */
  setPole(years: number, tail: number, head: number, glow = 1, off: [number, number] = [0, 0]) {
    const [x0, y0] = polePos(years), [px, py] = this.pivot, x = x0 + off[0], y = y0 + off[1];
    const dx = x - px, dy = y - py, L = Math.hypot(dx, dy);
    this.arm.rotation.y = Math.atan2(dy, dx);   // world z = -chart y
    this.bar.scale.set(Math.max(0.01, L - 0.068), 1, 1);
    this.bar.rotation.z = -Math.atan2(0.046 - EYE_H, L);   // the bar slopes down from the hub to the eye
    this.eye.position.set(x, Y_PAPER + EYE_H, -y);
    this.halo.position.set(x, Y_PAPER + 0.003, -y); (this.halo.material as THREE.MeshBasicMaterial).opacity = Math.min(1, glow);
    const n = this.ink.pts.length - 1, k = n / PERIOD;
    // the ink is solid from its start; once the tail leaves the start (the eraser at the end) the tail end fades in over 600 years
    this.ink.paint([HEX2.sr, HEX2.sg, HEX2.sb], (u) => (tail <= 1 ? 0.94 : 0.94 * Math.max(0, Math.min(1, (u * PERIOD - tail) / 600))), tail * k, head * k);
  }
  /** Polaris' own glow on the paper: p = its chart position, a = strength, s = scale (a slow pulse is the caller's) */
  setPolGlow(p: [number, number], a: number, s: number) {
    this.polGlow.visible = a > 0.002;
    this.polGlow.position.set(p[0], Y_PAPER + 0.0035, -p[1]); this.polGlow.scale.setScalar(s);
    (this.polGlow.material as THREE.MeshBasicMaterial).opacity = Math.min(1, a);
  }
  /** a bright comet running along the circle: its head at `a` years, length `len` years (a dark brass core under a white-hot additive streak) */
  setGlint(head: number, len: number, alpha: number) {
    const n = this.glint.pts.length - 1, i1 = alpha > 0.002 ? n : 0;
    // cyclic: a vertex's alpha depends on how far behind the head it sits along the circle
    const fall = (u: number) => {
      const d = (((head - u * PERIOD) % PERIOD) + PERIOD) % PERIOD;
      const q = 1 - d / len;
      return q > 0 ? q * q : 0;
    };
    this.glint.paint([1.5, 0.82, 0.5], (u) => alpha * fall(u), 0, i1);
    this.glintCore.paint([0.3, 0.09, 0.015], (u) => 0.65 * alpha * fall(u), 0, i1);
  }
  /** the full circle's guide, brightened (0..1) */
  setGuide(alpha: number) {
    const n = this.guide.pts.length - 1;
    this.guide.paint([1.4, 0.45, 0.25], () => alpha, 0, alpha > 0.002 ? n : 0);
  }
  /** focus the depth-of-field on the eye ring (view depth), with a strength that fades as the camera pulls back */
  focusOnEye(dist: number) {
    const v = this.eye.position.clone().applyMatrix4(this.camera.matrixWorldInverse);
    this.dofU.uFocus.value = -v.z;
    this.dofU.uDof.value = Math.max(0.12, Math.min(1, 1.6 - 0.3 * dist));
  }
  setRing(years: number) { this.ring.rotation.y = -(years / PERIOD) * TAU; }
  /** the dimension of the distance a-b, drawn parallel to it and offset to its left by `off` (world units); k 0..1: extension lines first, then the line runs from a's side to b's, then the far cap */
  dimPoints(a: [number, number], b: [number, number], off: number) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    return { a2: [a[0] + nx * off, a[1] + ny * off] as [number, number], b2: [b[0] + nx * off, b[1] + ny * off] as [number, number], n: [nx, ny] as [number, number] };
  }
  /** the dimension of the distance a-b, drawn parallel to it and offset to its left by `off` (world units); k 0..1: extension lines first, then the line runs from a's side to b's, then the far cap;
   *  hotK 0..1 runs a brass glow along the line (alpha hotA) */
  setDim(a: [number, number], b: [number, number], off: number, k: number, alpha: number, hotK = 0, hotA = 0) {
    this.dim.visible = alpha > 0.002 && k > 0;
    if (!this.dim.visible) return;
    this.dimMat.opacity = alpha; this.dimHotMat.opacity = hotA * alpha;
    const { a2, b2, n } = this.dimPoints(a, b, off);
    const seg = (name: string, p: [number, number], q: [number, number], f: number) => {
      const m = this.dim.getObjectByName(name)!, ddx = q[0] - p[0], ddy = q[1] - p[1];
      m.position.set(p[0], 0, -p[1]); m.rotation.y = Math.atan2(ddy, ddx); m.scale.x = Math.max(1e-4, Math.hypot(ddx, ddy) * f); m.visible = f > 0.002;
    };
    const ext = Math.min(1, k / 0.22), run = Math.max(0, Math.min(1, (k - 0.2) / 0.8)), far = k > 0.97 ? 1 : 0, c = 0.055;
    const over = (p: [number, number], d: number): [number, number] => [p[0] + n[0] * d, p[1] + n[1] * d];
    seg('e0', a, over(a2, off > 0 ? 0.035 : -0.035), ext);
    seg('e1', b, over(b2, off > 0 ? 0.035 : -0.035), far);
    seg('c0', [a2[0] - n[0] * c, a2[1] - n[1] * c], [a2[0] + n[0] * c, a2[1] + n[1] * c], ext);
    seg('c1', [b2[0] - n[0] * c, b2[1] - n[1] * c], [b2[0] + n[0] * c, b2[1] + n[1] * c], far);
    seg('line', a2, b2, run);
    seg('hot', a2, b2, hotA > 0.002 ? hotK : 0);
  }
  /** the scanning sweep: head at angle `a` (radians clockwise from the chart's top), alpha 0 hides it, w = the line's angular width (widened with the speed so the sub-frame copies blend) */
  setSweep(a: number, alpha: number, w = 0.0189) {
    this.sweep.visible = alpha > 0.002;
    const u = (this.sweep.material as THREE.ShaderMaterial).uniforms;
    u.uA!.value = a; u.uAlpha!.value = alpha; u.uW!.value = w;
  }
  /** the stamp over chart point c: h = height above the paper (0 = printed), rot radians, a = alpha, s = scale */
  setStamp(c: [number, number], h: number, rot: number, a: number, s: number) {
    this.stamp.visible = a > 0.002; this.stampShadow.visible = a > 0.002 && h > 0.001;
    (this.stamp.material as THREE.MeshBasicMaterial).opacity = a;
    this.stamp.position.set(c[0], Y_PAPER + 0.005 + h, -c[1]); this.stamp.rotation.set(-Math.PI / 2, 0, rot); this.stamp.scale.setScalar(s);
    this.stampShadow.position.set(c[0] + h * 0.22, Y_PAPER + 0.004, -c[1] + h * 0.18); this.stampShadow.rotation.set(-Math.PI / 2, 0, rot); this.stampShadow.scale.setScalar(s * (1 + h * 0.8));
    (this.stampShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - h * 1.6) * a;
  }
  /** the motes drift on closed loops (whole turns per `loop` seconds, so the piece loops) */
  setDust(t: number, loop: number) {
    const p = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute, b = this.dustBase, n = b.length / 4;
    for (let i = 0; i < n; i++) {
      const k = b[i * 4 + 3]!, ph = TAU * (t / loop) * k, s = i * 1.7;
      p.setXYZ(i, b[i * 4]! + 0.5 * Math.sin(ph + s), b[i * 4 + 1]! + 0.35 * Math.sin(ph * 1.0 + s * 0.7 + 1), b[i * 4 + 2]! + 0.5 * Math.cos(ph + s));
    }
    p.needsUpdate = true;
  }
  render(renderer: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget) {
    renderer.setRenderTarget(out);
    renderer.render(this.scene, this.camera);
  }
}

const lin = (h: string) => new THREE.Color(h);
const sc = lin(HEX.signal);
const HEX2 = { sr: sc.r, sg: sc.g, sb: sc.b };
void DEG; void UNIT; void pole; void project; void radec; void CHART_R;
export type { V3 };
