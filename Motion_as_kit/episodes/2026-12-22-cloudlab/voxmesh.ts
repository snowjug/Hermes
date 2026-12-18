// Voxel meshes for the Cloud Lab video: the project's REAL data (density volume, scaffold, light cache) as chunky voxels.
// Only exposed faces are emitted; every face vertex carries baked ambient occlusion, the voxel's centre (for the pop-in) and the
// real sun / sky visibility from the engine's light cache for all seven lighting rigs, so the shader can blend between rigs.
import * as THREE from 'three';

export interface VoxPack {
  grid: [number, number, number]; n: number;
  x: string; y: string; z: string; dens?: string; owner?: string; val?: string;
  sun: string[]; sky: string[]; span: number[]; center: number; lights: string[]; pool?: number;
  ellipsoids?: { n: number; centre_uv: number[][]; radii_uv: number[][] };
}
export interface Vox {
  grid: [number, number, number]; n: number;
  x: Uint8Array; y: Uint8Array; z: Uint8Array; dens?: Uint8Array; owner?: Uint16Array;
  sun: Uint8Array[]; sky: Uint8Array[]; span: number[]; center: number;
  ellipsoids?: VoxPack['ellipsoids'];
}
const dec = (s: string) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
export function decodeVox(p: VoxPack): Vox {
  const own = p.owner ? dec(p.owner) : undefined;
  return {
    grid: p.grid, n: p.n, x: dec(p.x), y: dec(p.y), z: dec(p.z), dens: p.dens ? dec(p.dens) : undefined,
    owner: own ? new Uint16Array(own.buffer, own.byteOffset, own.length >> 1) : undefined,
    sun: p.sun.map(dec), sky: p.sky.map(dec), span: p.span, center: p.center, ellipsoids: p.ellipsoids,
  };
}

export interface BuildOpts {
  /** world size of one voxel */
  size: number;
  /** pop-in delay 0..1 for voxel i at cell (x, y, z) */
  delay?: (i: number, x: number, y: number, z: number) => number;
  /** base colour (linear) of voxel i, used by the "owner" / flat styles */
  albedo?: (i: number) => [number, number, number];
  /** light slots: 7 for the cumulus (all rigs), 1 for the family models */
  lights?: number;
  /** AO strength 0..1 */
  ao?: number;
  /** 'grid': x/z centred on the grid, y from the grid floor (grids that share a uv box line up); 'bbox': centred on the voxels' own box, y from their lowest voxel */
  centre?: 'grid' | 'bbox';
}
export interface Built {
  geo: THREE.BufferGeometry;
  /** world-space bounding box of the voxels (in the mesh's own coordinates) */
  min: THREE.Vector3; max: THREE.Vector3; centre: THREE.Vector3;
  voxels: number; quads: number;
  /** world centres of all voxels (for shadows) and their delays */
  cx: Float32Array; cy: Float32Array; cz: Float32Array; dl: Float32Array;
}

const DIRS: { n: [number, number, number]; t1: [number, number, number]; t2: [number, number, number]; off: number }[] = [
  { n: [1, 0, 0], t1: [0, 1, 0], t2: [0, 0, 1], off: 1 }, { n: [-1, 0, 0], t1: [0, 0, 1], t2: [0, 1, 0], off: 0 },
  { n: [0, 1, 0], t1: [0, 0, 1], t2: [1, 0, 0], off: 1 }, { n: [0, -1, 0], t1: [1, 0, 0], t2: [0, 0, 1], off: 0 },
  { n: [0, 0, 1], t1: [1, 0, 0], t2: [0, 1, 0], off: 1 }, { n: [0, 0, -1], t1: [0, 1, 0], t2: [1, 0, 0], off: 0 },
];
const CORNERS: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const AOCURVE = [0.5, 0.68, 0.84, 1.0];

/** Build a mesh from a voxel set. Engine cells (x, y, z) become world (x, y, -z): the engine looks along +z, three along -z. */
export function buildVoxMesh(v: Vox, o: BuildOpts): Built {
  const [nx, ny, nz] = v.grid, n = v.n, L = o.lights ?? v.sun.length, aoK = o.ao ?? 1;
  const occ = new Int32Array(nx * ny * nz).fill(-1);
  const at = (x: number, y: number, z: number) => (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? -1 : occ[(z * ny + y) * nx + x]!);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) {
    occ[(v.z[i]! * ny + v.y[i]!) * nx + v.x[i]!] = i;
    x0 = Math.min(x0, v.x[i]!); x1 = Math.max(x1, v.x[i]! + 1); y0 = Math.min(y0, v.y[i]!); z0 = Math.min(z0, v.z[i]!); z1 = Math.max(z1, v.z[i]! + 1);
  }
  const bbox = o.centre === 'bbox';
  const cxm = bbox ? (x0 + x1) / 2 : nx / 2, czm = bbox ? (z0 + z1) / 2 : nz / 2, yb = bbox ? y0 : 0, s = o.size;
  const W = (x: number, y: number, z: number): [number, number, number] => [(x - cxm) * s, (y - yb) * s, -(z - czm) * s];
  // count faces
  let quads = 0;
  for (let i = 0; i < n; i++) for (const d of DIRS) if (at(v.x[i]! + d.n[0], v.y[i]! + d.n[1], v.z[i]! + d.n[2]) < 0) quads++;
  const V = quads * 4;
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), cen = new Float32Array(V * 3), uv = new Float32Array(V * 2);
  const ao = new Float32Array(V), dly = new Float32Array(V), dens = new Float32Array(V), alb = new Float32Array(V * 3);
  const sunA = new Float32Array(V * 4), sunB = new Float32Array(V * 4), skyA = new Float32Array(V * 4), skyB = new Float32Array(V * 4);
  const idx = new Uint32Array(quads * 6);
  const cxs = new Float32Array(n), cys = new Float32Array(n), czs = new Float32Array(n), dls = new Float32Array(n);
  let vi = 0, qi = 0;
  for (let i = 0; i < n; i++) {
    const X = v.x[i]!, Y = v.y[i]!, Z = v.z[i]!;
    const c = W(X + 0.5, Y + 0.5, Z + 0.5);
    cxs[i] = c[0]; cys[i] = c[1]; czs[i] = c[2];
    const dl = o.delay ? o.delay(i, X, Y, Z) : 0;
    dls[i] = dl;
    const al = o.albedo ? o.albedo(i) : [1, 1, 1] as [number, number, number];
    for (const d of DIRS) {
      if (at(X + d.n[0], Y + d.n[1], Z + d.n[2]) >= 0) continue;
      const aoV: number[] = [];
      for (const [s1, s2] of CORNERS) {
        const u1 = s1 ? 1 : -1, u2 = s2 ? 1 : -1;
        const px = X + d.n[0], py = Y + d.n[1], pz = Z + d.n[2];
        const a = at(px + u1 * d.t1[0], py + u1 * d.t1[1], pz + u1 * d.t1[2]) >= 0 ? 1 : 0;
        const b = at(px + u2 * d.t2[0], py + u2 * d.t2[1], pz + u2 * d.t2[2]) >= 0 ? 1 : 0;
        const cc = at(px + u1 * d.t1[0] + u2 * d.t2[0], py + u1 * d.t1[1] + u2 * d.t2[1], pz + u1 * d.t1[2] + u2 * d.t2[2]) >= 0 ? 1 : 0;
        aoV.push(a && b ? 0 : 3 - (a + b + cc));
      }
      const base = vi;
      CORNERS.forEach(([s1, s2], k) => {
        // the face plane sits at the cell edge along the normal axis (+1 for a positive normal, 0 for a negative one)
        const fx = X + (d.n[0] > 0 ? 1 : 0) * Math.abs(d.n[0]) + s1 * d.t1[0] + s2 * d.t2[0];
        const fy = Y + (d.n[1] > 0 ? 1 : 0) * Math.abs(d.n[1]) + s1 * d.t1[1] + s2 * d.t2[1];
        const fz = Z + (d.n[2] > 0 ? 1 : 0) * Math.abs(d.n[2]) + s1 * d.t1[2] + s2 * d.t2[2];
        const q = W(fx, fy, fz), j = vi++;
        pos[j * 3] = q[0]; pos[j * 3 + 1] = q[1]; pos[j * 3 + 2] = q[2];
        nor[j * 3] = d.n[0]; nor[j * 3 + 1] = d.n[1]; nor[j * 3 + 2] = -d.n[2];
        cen[j * 3] = c[0]; cen[j * 3 + 1] = c[1]; cen[j * 3 + 2] = c[2];
        uv[j * 2] = s1; uv[j * 2 + 1] = s2;
        ao[j] = AOCURVE[aoV[k]!]! * aoK + (1 - aoK);
        dly[j] = dl;
        dens[j] = v.dens ? v.dens[i]! / 255 : 1;
        alb[j * 3] = al[0]; alb[j * 3 + 1] = al[1]; alb[j * 3 + 2] = al[2];
        for (let l = 0; l < Math.min(L, 8); l++) {
          const su = (v.sun[Math.min(l, v.sun.length - 1)]![i]!) / 255, sk = (v.sky[Math.min(l, v.sky.length - 1)]![i]!) / 255;
          (l < 4 ? sunA : sunB)[j * 4 + (l & 3)] = su;
          (l < 4 ? skyA : skyB)[j * 4 + (l & 3)] = sk;
        }
      });
      const a0 = aoV[0]! + aoV[2]!, a1 = aoV[1]! + aoV[3]!;
      if (a0 >= a1) idx.set([base, base + 1, base + 2, base, base + 2, base + 3], qi * 6); else idx.set([base + 1, base + 2, base + 3, base + 1, base + 3, base], qi * 6);
      qi++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('aCentre', new THREE.BufferAttribute(cen, 3)); geo.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aAO', new THREE.BufferAttribute(ao, 1)); geo.setAttribute('aDelay', new THREE.BufferAttribute(dly, 1));
  geo.setAttribute('aDens', new THREE.BufferAttribute(dens, 1)); geo.setAttribute('aAlbedo', new THREE.BufferAttribute(alb, 3));
  geo.setAttribute('aSunA', new THREE.BufferAttribute(sunA, 4)); geo.setAttribute('aSunB', new THREE.BufferAttribute(sunB, 4));
  geo.setAttribute('aSkyA', new THREE.BufferAttribute(skyA, 4)); geo.setAttribute('aSkyB', new THREE.BufferAttribute(skyB, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mn = new THREE.Vector3(...W(x0, y0, z1)), mx = new THREE.Vector3(...W(x1, v.y.reduce((a, b) => Math.max(a, b), 0) + 1, z0));
  geo.boundingBox = new THREE.Box3(mn.clone(), mx.clone());
  geo.boundingSphere = new THREE.Sphere(mn.clone().add(mx).multiplyScalar(0.5), mn.distanceTo(mx) / 2 + s);
  return { geo, min: mn, max: mx, centre: mn.clone().add(mx).multiplyScalar(0.5), voxels: n, quads, cx: cxs, cy: cys, cz: czs, dl: dls };
}

// ---------------------------------------------------------------------------------------------- the material
export const VOX_VERT = /* glsl */ `
attribute vec3 aCentre; attribute vec2 aUV; attribute float aAO; attribute float aDelay; attribute float aDens; attribute vec3 aAlbedo;
attribute vec4 aSunA; attribute vec4 aSunB; attribute vec4 aSkyA; attribute vec4 aSkyB;
uniform float uGrow; uniform float uSpread; uniform float uBack; uniform vec4 uWa; uniform vec4 uWb; uniform vec3 uShift; uniform float uTime; uniform vec3 uDrift;
uniform float uSweep; uniform vec3 uSwOrg; uniform vec3 uSwDir; uniform float uSwFront; uniform float uSwW;
varying vec3 vN; varying vec3 vW; varying vec2 vUV; varying float vAO; varying float vSun; varying float vSky; varying float vDens; varying vec3 vAlb; varying float vPop; varying vec3 vC;
void main() {
  float k = clamp((uGrow - aDelay * uSpread) / max(1.0 - uSpread, 0.02), 0.0, 1.0);
  // pop with overshoot (easeOutBack), exactly 0 before and 1 after
  float s = k <= 0.0 ? 0.0 : 1.0 + (1.0 + uBack) * pow(k - 1.0, 3.0) + uBack * pow(k - 1.0, 2.0);
  vec3 c = aCentre + uShift;
  // wind: a shear that grows with height, plus a gentle bob per voxel (uDrift.z: a sway of the whole cloud)
  c.x += uDrift.x * (aCentre.y) * 0.02 + uDrift.y * sin(uTime * 1.3 + aCentre.y * 0.35 + aCentre.z * 0.21) * 0.35 + uDrift.z * sin(uTime * 0.7);
  // the erosion front: the fine voxels pop in behind it (mode 1), the coarse ones shrink away as it passes (mode 2)
  if (uSweep > 0.5) {
    float a = dot((modelMatrix * vec4(c, 1.0)).xyz - uSwOrg, uSwDir);
    if (uSweep < 1.5) { float kk = clamp((uSwFront - a) / max(uSwW, 0.01), 0.0, 1.0); s *= kk <= 0.0 ? 0.0 : 1.0 + (1.0 + uBack) * pow(kk - 1.0, 3.0) + uBack * pow(kk - 1.0, 2.0); }
    else s *= smoothstep(uSwFront - 0.6 * uSwW, uSwFront + 0.2 * uSwW, a);
  }
  vec3 p = c + (position - aCentre) * s;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz; vC = (modelMatrix * vec4(c, 1.0)).xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vUV = aUV; vAO = aAO; vDens = aDens; vAlb = aAlbedo; vPop = s;
  vSun = dot(aSunA, uWa) + dot(aSunB, uWb); vSky = dot(aSkyA, uWa) + dot(aSkyB, uWb);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const VOX_FRAG = /* glsl */ `
uniform vec3 uSun; uniform vec3 uSunReal; uniform vec3 uLit; uniform vec3 uAmb; uniform vec3 uShade; uniform float uStyle; uniform float uTime;
uniform vec3 uFogCol; uniform float uFogK; uniform float uBright; uniform float uEdge; uniform vec3 uTint; uniform float uTintK; uniform float uFlash; uniform float uMixCol; uniform float uHeat;
uniform float uSweep; uniform vec3 uSwOrg; uniform vec3 uSwDir; uniform float uSwFront; uniform float uSwW; uniform float uDensK;
varying vec3 vN; varying vec3 vW; varying vec2 vUV; varying float vAO; varying float vSun; varying float vSky; varying float vDens; varying vec3 vAlb; varying float vPop; varying vec3 vC;
vec3 heat(float v) {
  vec3 a = vec3(0.05, 0.03, 0.14), b = vec3(0.62, 0.12, 0.40), c = vec3(1.0, 0.42, 0.20), d = vec3(1.0, 0.92, 0.55);
  return mix(mix(mix(a, b, smoothstep(0.0, 0.3, v)), c, smoothstep(0.25, 0.65, v)), d, smoothstep(0.6, 1.0, v));
}
void main() {
  if (vPop < 0.002) discard;
  // the erosion front: mode 1 (the eroded cloud) shows only what the front has passed, mode 2 (the coarse scaffold) only what it has not reached
  float swA = dot(vC - uSwOrg, uSwDir), swEdge = 0.0;
  if (uSweep > 0.5) {
    if (uSweep < 1.5) { if (swA > uSwFront) discard; } else { if (swA < uSwFront - 0.4 * uSwW) discard; }
    swEdge = exp(-pow((swA - uSwFront) / uSwW, 2.0));
  }
  vec3 N = normalize(vN);
  float nl = max(dot(N, uSun), 0.0);
  // the cache stores 1/(1+.24 tau): on the surface voxels of a dense cloud it is small even where the sun reaches, so the range is stretched
  float sunV = smoothstep(0.04, 0.5, vSun), skyV = smoothstep(0.08, 0.65, vSky);
  float topLight = 0.7 + 0.3 * N.y;
  vec3 albedo = uStyle < 0.5 ? vAlb : (uStyle < 1.5 ? mix(vec3(1.0, 0.985, 0.96), vAlb, uMixCol) : vAlb);
  vec3 col;
  if (uStyle < 2.5) {
    // data-lit: the engine's own sun visibility and open sky modulate a key light; a thin rim glows when the eye looks toward the real sun
    float wrap = clamp((dot(N, uSun) + 0.3) / 1.3, 0.0, 1.0);
    vec3 V = normalize(cameraPosition - vW);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    float against = pow(max(dot(-V, uSunReal), 0.0), 1.5);
    vec3 ambient = uAmb * (0.5 + 0.5 * skyV) * topLight * 0.85;
    vec3 direct = uLit * wrap * mix(0.4, 1.0, sunV);
    col = albedo * (ambient + direct * 0.95) * mix(1.0, vAO, 0.92);
    // a warm bounce on the undersides, and the silver lining
    col += albedo * vec3(1.0, 0.55, 0.4) * 0.2 * max(-N.y, 0.0);
    col += uLit * fres * against * 0.9 * (1.0 - 0.5 * vDens);
    col = mix(col, col * uShade, (1.0 - sunV) * 0.42);
    // the false-colour view of the light cache (stage 3)
    col = mix(col, heat(sunV * (0.55 + 0.45 * skyV)) * (0.55 + 0.45 * vAO) * (0.8 + 0.5 * nl), uHeat);
  } else if (uStyle < 3.5) {
    // false colour of the light cache (sun visibility)
    col = heat(sunV * (0.55 + 0.45 * skyV)) * (0.55 + 0.45 * vAO) * (0.8 + 0.5 * nl);
  } else {
    // plain voxel (platform, props): ambient + wrapped sun, no data
    float wrap = clamp((dot(N, uSun) + 0.25) / 1.25, 0.0, 1.0);
    col = albedo * (uAmb * topLight + uLit * wrap * 0.8) * vAO;
  }
  // hairline between voxels: a darkening on each face's border, never thinner than ~1.4 px (no crawling at sub-pixel widths) and gone at a distance
  vec2 e = min(vUV, 1.0 - vUV); float fw = max(fwidth(vUV.x), fwidth(vUV.y));
  float edge = smoothstep(0.0, max(0.06, 1.4 * fw), min(e.x, e.y));
  float dist = length(vW - cameraPosition);
  col *= mix(1.0, 0.86 + 0.14 * edge, uEdge * (1.0 - smoothstep(110.0, 220.0, dist)));
  // density view (stage 2): the density mask of each cell (the engine's volume keeps 0.5 to 1 here), cold indigo where thin, rose, then butter where thick
  float dn = smoothstep(0.5, 0.99, vDens);
  vec3 dcol = dn < 0.5 ? mix(vec3(0.22, 0.20, 0.62), vec3(0.92, 0.38, 0.52), dn * 2.0) : mix(vec3(0.92, 0.38, 0.52), vec3(1.0, 0.82, 0.38), dn * 2.0 - 1.0);
  col = mix(col, dcol * (0.55 + 0.42 * vAO), uDensK);
  col += swEdge * vec3(1.0, 0.45, 0.22) * 0.85;
  col = mix(col, col * uTint, uTintK);
  col += uFlash * vec3(1.0, 0.8, 0.5);
  float d = length(vW - cameraPosition);
  col = mix(col, uFogCol, 1.0 - exp(-d * uFogK));
  gl_FragColor = vec4(col * uBright, 1.0);
}`;

export interface VoxMatOpts { style: number }
export function voxMaterial(style: number) {
  return new THREE.ShaderMaterial({
    vertexShader: VOX_VERT, fragmentShader: VOX_FRAG, side: THREE.BackSide,
    uniforms: {
      uGrow: { value: 1 }, uSpread: { value: 0.7 }, uBack: { value: 2.2 },
      uWa: { value: new THREE.Vector4(0, 0, 0, 1) }, uWb: { value: new THREE.Vector4(0, 0, 0, 0) },
      uShift: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() }, uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, uSunReal: { value: new THREE.Vector3(0.5, 0.5, -0.5) }, uLit: { value: new THREE.Vector3(1, 1, 1) }, uAmb: { value: new THREE.Vector3(0.3, 0.3, 0.4) }, uShade: { value: new THREE.Vector3(0.8, 0.8, 1) },
      uStyle: { value: style }, uFogCol: { value: new THREE.Vector3(0.5, 0.5, 0.6) }, uFogK: { value: 0.004 }, uBright: { value: 1 }, uEdge: { value: 1 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uTintK: { value: 0 }, uFlash: { value: 0 }, uMixCol: { value: 0 }, uHeat: { value: 0 },
      uSweep: { value: 0 }, uSwOrg: { value: new THREE.Vector3() }, uSwDir: { value: new THREE.Vector3(1, 0, 0) }, uSwFront: { value: 0 }, uSwW: { value: 3 }, uDensK: { value: 0 },
    },
  });
}
