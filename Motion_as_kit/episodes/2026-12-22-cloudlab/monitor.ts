// The diorama's monitor: a voxel TV frame on a stand with a screen that shows the project's REAL renders (cross-faded through a pixel mosaic).
import * as THREE from 'three';
import { buildVoxMesh, voxMaterial, type Vox } from '@ep/voxmesh';
import { lin } from '@kit/_ui';

export const MON_W = 44, MON_H = 24.75;

const SCREEN_FRAG = /* glsl */ `
uniform sampler2D uA; uniform sampler2D uB; uniform float uMix; uniform float uPix; uniform float uReveal; uniform float uBright; uniform float uTime; uniform vec3 uIdle;
uniform float uScan; uniform float uFlash; uniform vec2 uRes; uniform float uCrop; uniform float uNoise;
varying vec2 vUv;
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  vec2 blk = max(vec2(uPix), vec2(1.0)) / uRes;
  vec2 cell = floor(uv / blk);
  vec2 q = uPix > 1.01 ? (cell + 0.5) * blk : uv;
  // a slight crop-zoom so the picture can push in
  q = (q - 0.5) / uCrop + 0.5;
  vec3 a = texture2D(uA, q).rgb, b = texture2D(uB, q).rgb;
  vec3 col = mix(a, b, uMix);
  // random-block reveal: blocks not yet "arrived" show the idle pattern
  float hh = fract(cell.x * 0.7548776662 + cell.y * 0.5698402910);
  float on = step(hh, uReveal);
  // idle: a dark screen with a slow scan sweep (not a checkerboard)
  float sweep = pow(max(0.0, 1.0 - abs(fract(uv.y * 0.8 - uTime * 0.4) - 0.5) * 7.0), 2.0);
  vec3 idle = uIdle * (0.42 + 0.9 * sweep) + 0.025 * h21(cell + floor(uTime * 12.0));
  col = mix(idle, col, on);
  // scanlines and a soft vignette: it is a little TV
  float sl = 1.0 - uScan * (0.5 + 0.5 * sin(uv.y * uRes.y * 3.14159));
  col *= sl;
  col *= 1.0 - 0.35 * dot(uv - 0.5, uv - 0.5) * 2.0;
  col += uNoise * (h21(gl_FragCoord.xy + floor(uTime * 30.0)) - 0.5);
  col += uFlash * vec3(1.0, 0.9, 0.7);
  gl_FragColor = vec4(col * uBright, 1.0);
}`;

export class Monitor {
  group = new THREE.Group();
  screen: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  blank: THREE.Texture;
  constructor(public three: THREE.Scene) {
    // frame: front rim (2 cells wide, 2 deep) and a back plate
    const nx = 48, ny = 29, nz = 4, xs: number[] = [], ys: number[] = [], zs: number[] = [], cols: [number, number, number][] = [];
    const ds = (c: [number, number, number], k: number): [number, number, number] => { const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return [c[0] + (l - c[0]) * k, c[1] + (l - c[1]) * k, c[2] + (l - c[2]) * k]; };
    const F1 = ds(lin('#FFD166'), 0.2), F2 = ds(lin('#FF7B54'), 0.2), BK = lin('#33264F');
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const border = x < 2 || x >= nx - 2 || y < 2 || y >= ny - 2;
      if (z === nz - 1) { xs.push(x); ys.push(y); zs.push(z); cols.push([BK[0], BK[1], BK[2]]); continue; }
      if (!border) continue;
      xs.push(x); ys.push(y); zs.push(z);
      const c = z === 0 ? (y >= ny - 2 || x < 2 ? F1 : F2) : F2;
      cols.push([c[0], c[1], c[2]]);
    }
    const frame: Vox = { grid: [nx, ny, nz], n: xs.length, x: Uint8Array.from(xs), y: Uint8Array.from(ys), z: Uint8Array.from(zs), sun: [new Uint8Array(xs.length)], sky: [new Uint8Array(xs.length)], span: [1, 1, 1], center: 0 };
    const fb = buildVoxMesh(frame, { size: 1, albedo: (i) => cols[i]!, lights: 1, ao: 1 });
    this.frameMat = voxMaterial(4);
    const fm = new THREE.Mesh(fb.geo, this.frameMat); fm.frustumCulled = false;
    fm.position.set(0, 7.5, 0);
    this.group.add(fm);
    // stand
    const stand = (w: number, h: number, d: number, x: number, y: number, z: number, col: string) => {
      const v: Vox = (() => { const X: number[] = [], Y: number[] = [], Z: number[] = []; for (let k = 0; k < d; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { X.push(i); Y.push(j); Z.push(k); } return { grid: [w, h, d], n: X.length, x: Uint8Array.from(X), y: Uint8Array.from(Y), z: Uint8Array.from(Z), sun: [new Uint8Array(X.length)], sky: [new Uint8Array(X.length)], span: [1, 1, 1], center: 0 } as Vox; })();
      const c = lin(col);
      const b = buildVoxMesh(v, { size: 1, albedo: () => [c[0], c[1], c[2]], lights: 1, ao: 1 });
      const m = new THREE.Mesh(b.geo, this.frameMat); m.frustumCulled = false; m.position.set(x, y, z); this.group.add(m);
    };
    stand(8, 7, 4, 0, 0.5, 0, '#6B5B95');
    stand(22, 1, 12, 0, -0.5, 0, '#FFD166');
    // the screen plane sits in the recess: the back plate's front face
    this.blank = new THREE.DataTexture(new Uint8Array([20, 14, 40, 255]), 1, 1); this.blank.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uA: { value: this.blank }, uB: { value: this.blank }, uMix: { value: 0 }, uPix: { value: 1 }, uReveal: { value: 1 }, uBright: { value: 1.1 }, uTime: { value: 0 }, uIdle: { value: new THREE.Vector3(...lin('#33264F')) },
        uScan: { value: 0.035 }, uFlash: { value: 0 }, uRes: { value: new THREE.Vector2(960, 540) }, uCrop: { value: 1 }, uNoise: { value: 0.02 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SCREEN_FRAG,
    });
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(MON_W, MON_H), this.mat);
    // frame cells: x 0..47 centred -> world x -24..24; the window is x -22..22, y 2..27 (cells) -> centre y = 7.5 + 14.5
    this.screen.position.set(0, 7.5 + 14.5, -(3 - 2) + 0.55);
    this.group.add(this.screen);
    this.three.add(this.group);
  }
  frameMat: THREE.ShaderMaterial;
  /** centre of the screen in world space */
  centre() { return this.screen.getWorldPosition(new THREE.Vector3()); }
}
