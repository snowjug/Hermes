// Tilt-shift for the miniature look: the 3D scene renders into its own target and a quarter-resolution blur is mixed back in
// above and below a sharp band (screen space). Cheap enough for the software renderer: the blur runs on 1/16 of the pixels.
import * as THREE from 'three';
import { FSPass, makeRT, W, H } from '@engine/gl';

export class TiltShift {
  private full = makeRT(W, H);
  private down = makeRT(W / 4, H / 4, { depthBuffer: false });
  private soft = makeRT(W / 4, H / 4, { depthBuffer: false });
  private shrink = new FSPass(
    `uniform sampler2D src; uniform vec2 px;
     void main() { fragColor = 0.25 * (texture(src, vUv + px * vec2(-1.0, -1.0)) + texture(src, vUv + px * vec2(1.0, -1.0)) + texture(src, vUv + px * vec2(-1.0, 1.0)) + texture(src, vUv + px * vec2(1.0, 1.0))); }`,
    { src: { value: null }, px: { value: new THREE.Vector2() } },
  );
  private blur = new FSPass(
    `uniform sampler2D src; uniform vec2 px; uniform float radius;
     void main() {
       vec4 sum = vec4(0.0);
       for (int i = 0; i < 14; i++) {
         float r = sqrt((float(i) + 0.5) / 14.0) * radius, a = float(i) * 2.39996323;
         sum += texture(src, vUv + vec2(cos(a), sin(a)) * r * px);
       }
       fragColor = sum / 14.0;
     }`,
    { src: { value: null }, px: { value: new THREE.Vector2() }, radius: { value: 2.6 } },
  );
  private mixBack = new FSPass(
    `uniform sampler2D sharpTex; uniform sampler2D softTex; uniform float focusY; uniform float halfBand; uniform float amount;
     void main() {
       float k = smoothstep(0.0, 0.24, abs(vUv.y - focusY) - halfBand) * amount;
       fragColor = mix(texture(sharpTex, vUv), texture(softTex, vUv), k);
     }`,
    { sharpTex: { value: null }, softTex: { value: null }, focusY: { value: 0.45 }, halfBand: { value: 0.16 }, amount: { value: 1 } },
  );

  /** focus: screen y of the sharp band's centre (0 = top); amount 0..1 */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, out: THREE.WebGLRenderTarget, focus: number, amount: number) {
    r.setRenderTarget(this.full);
    r.clear();
    r.render(scene, cam);
    this.shrink.u.src!.value = this.full.texture;
    (this.shrink.u.px!.value as THREE.Vector2).set(1 / this.full.width, 1 / this.full.height);
    this.shrink.render(r, this.down);
    this.blur.u.src!.value = this.down.texture;
    (this.blur.u.px!.value as THREE.Vector2).set(1 / this.down.width, 1 / this.down.height);
    this.blur.render(r, this.soft);
    this.mixBack.u.sharpTex!.value = this.full.texture;
    this.mixBack.u.softTex!.value = this.soft.texture;
    this.mixBack.u.focusY!.value = 1 - focus;
    this.mixBack.u.amount!.value = amount;
    this.mixBack.render(r, out);
  }
}
