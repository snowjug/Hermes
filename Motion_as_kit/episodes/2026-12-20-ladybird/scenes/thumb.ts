// THUMB A: the thumbnail, rendered as a still after the end of the timeline. One lit tower in front of three dark engines; the claim in huge type.
import type { Frame, PostOverrides } from '@engine/scene';
import { IsoCity, camPath, PLOTS, type CamPose } from '@ep/isocity';
import { HEAVYW, HEAVY, MONOB, BONE, SIG, INK, MINT, EMB, glass, chip, lab, rgb, type C } from '@ep/ui';

export default class ThumbA extends IsoCity {
  fn = camPath([{ t: 0, p: [6.0, 5.2, 22], l: [-12, 6.5, -8], fov: 38 }, { t: 1e6, p: [6.0, 5.2, 22], l: [-12, 6.5, -8], fov: 38 }]);
  camAt(_t: number): CamPose { return this.fn(0); }
  worldState(_t: number) {
    this.groundMat.uniforms.uReveal!.value = 5;
    for (const p of PLOTS) this.setPav(p.id, { rise: p.id === 'hub' ? 1 : 0, lit: 2.0, hot: 1.4, pad: p.id === 'hub' ? 1 : 0 });
    for (const m of this.mono) { m.g.visible = true; m.side.emissiveIntensity = 0.08; }
  }
  override draw(c: C, _f: Frame) {
    c.save(); c.shadowColor = 'rgba(2,6,20,0.95)'; c.shadowBlur = 40;
    c.font = `${0}px sans-serif`;
    lab(c, '\u201CBUILT FROM', 70, 296, 176, HEAVYW, BONE, { sp: 2 });
    lab(c, 'SCRATCH\u201D', 70, 476, 176, HEAVYW, SIG, { sp: 2 });
    lab(c, 'LADYBIRD', 70, 700, 124, HEAVYW, BONE, { sp: 6 });
    c.restore();
    c.fillStyle = SIG; c.fillRect(74, 504, 640, 10);
    chip(c, 'ITS MAKERS SAY:', 450, 100, { size: 66, acc: EMB, fill: EMB, col: INK, sp: 3 });
    chip(c, 'FREE', 1720, 100, { size: 58, acc: MINT, fill: MINT, col: INK, sp: 4 });
  }
  override top(_c: C, _f: Frame) {}
  override post(_f: Frame): PostOverrides { return { bloom: 0.7, bloomThreshold: 0.75, vignette: 0.5, grain: 0.02, halation: 0.05, ca: 0.6 }; }
}
