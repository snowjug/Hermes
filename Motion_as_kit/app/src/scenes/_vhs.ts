// A plate base for pictures that are filmed by a tape machine: the whole frame is drawn into an offscreen target and then pushed through a VHS pass
// (line jitter, a rolling tracking band that tears the picture, chroma bleed, scanlines, noise, rewind smear), and only then post. Subclasses
// give `glitch`, `track`, `rew` and `noise` as functions of time (0..1) to drive the pass, and draw as any Stage (bg, mid, draw, top, lines).
import * as THREE from 'three';
import { FSPass, makeRT, W, H } from '../engine/gl';
import type { Frame, PostOverrides } from '../engine/scene';
import { Stage } from './_stage';

const VHS_GLSL = /* glsl */ `
uniform sampler2D src; uniform float uTime; uniform vec2 uRes;
uniform float uGlitch; uniform float uTrack; uniform float uRew; uniform float uNoise; uniform float uBand;
vec3 samp(vec2 uv) { return texture(src, uv).rgb; }
void main() {
  vec2 uv = vUv;
  float y = uv.y * uRes.y;
  float fr = floor(uTime * 30.0);
  // per-line horizontal jitter, more when glitching
  float lj = (hash12(vec2(floor(y / 2.0), fr)) - 0.5) * (0.0006 + 0.005 * uGlitch);
  // a tracking band rolls down the picture; inside it the lines tear sideways
  float bandY = 1.0 - fract(uTime * 0.09 + uTrack * 0.37);
  float d = uv.y - bandY;
  float inBand = uBand * smoothstep(-0.012, 0.0, d) * (1.0 - smoothstep(0.0, 0.05, d));
  float tear = (hash12(vec2(floor(y / 3.0), fr + 7.0)) - 0.5) * 0.05 * inBand;
  // rewind: the whole picture smears sideways in bars
  float rew = uRew * (hash12(vec2(floor(y / 7.0), fr)) - 0.45) * 0.08;
  uv.x += lj + tear + rew;
  float cb = 0.0014 + 0.005 * uGlitch;
  vec3 col = vec3(samp(uv + vec2(cb, 0.0)).r, samp(uv).g, samp(uv - vec2(cb * 1.6, 0.0)).b);
  vec3 sm = 0.25 * (samp(uv + vec2(0.003, 0.0)) + samp(uv + vec2(0.007, 0.0)) + samp(uv - vec2(0.003, 0.0)) + samp(uv - vec2(0.007, 0.0)));
  col = mix(col, sm, 0.3);
  col *= 0.88 + 0.12 * sin(y * 3.14159);
  float n = hash12(vec2(gl_FragCoord.x * 0.5, y + fr * 17.0));
  col += (n - 0.5) * (0.03 + 0.09 * uNoise + 0.22 * inBand);
  col += step(0.9994, hash12(vec2(floor(gl_FragCoord.x / 2.0), floor(y / 2.0) + fr * 3.0))) * 0.45;
  col += inBand * 0.05 * step(0.5, hash12(vec2(floor(uv.x * 70.0), fr)));
  col *= 1.0 - 0.35 * dot(vUv - 0.5, vUv - 0.5);
  fragColor = vec4(col, 1.0);
}`;

export abstract class VhsStage extends Stage {
  protected rt = makeRT();
  protected vhs = new FSPass(VHS_GLSL, {
    src: { value: null }, uTime: { value: 0 }, uRes: { value: [W, H] }, uGlitch: { value: 0 }, uTrack: { value: 0 }, uRew: { value: 0 }, uNoise: { value: 0 }, uBand: { value: 1 },
  });
  /** 0..1: how much the lines jitter and the colours split */
  glitch(_t: number) { return 0; }
  /** a value that moves the tracking band's phase (jumps make it snap) */
  track(_t: number) { return 0; }
  /** 0..1: how strong the tracking band is */
  band(_t: number) { return 1; }
  /** 0..1: rewind smear */
  rew(_t: number) { return 0; }
  /** 0..1: extra picture noise */
  noise(_t: number) { return 0; }

  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    this.bg(f, this.rt);
    this.mid(f, this.rt);
    const U = this.ui;
    U.clear();
    const c = U.ctx;
    this.draw(c, f);
    this.top(c, f);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0;
    comp.draw(renderer, U.upload(), this.rt);
    const u = this.vhs.u, t = f.t;
    u.src!.value = this.rt.texture; u.uTime!.value = t; u.uGlitch!.value = this.glitch(t); u.uTrack!.value = this.track(t);
    u.uRew!.value = this.rew(t); u.uNoise!.value = this.noise(t); u.uBand!.value = this.band(t);
    this.vhs.render(renderer, out);
    this.fx.clear();
    this.lines(this.fx, f);
    if (this.fx.count) this.fx.render(renderer, out);
    return { hud: 0, ...this.post(f) };
  }
}
