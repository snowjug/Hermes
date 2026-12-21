// THUMB B: the whole city seen from above and a giant 11.
import type { Frame, PostOverrides } from '@engine/scene';
import { IsoCity, camPath, PLOTS, type CamPose } from '@ep/isocity';
import { HEAVYW, MONOB, BONE, SIG, INK, EMB, glass, chip, lab, rgb, type C } from '@ep/ui';

export default class ThumbB extends IsoCity {
  fn = camPath([{ t: 0, p: [20, 24, 36], l: [-13, 1.5, 0], fov: 30 }, { t: 1e6, p: [20, 24, 36], l: [-13, 1.5, 0], fov: 30 }]);
  camAt(_t: number): CamPose { return this.fn(0); }
  worldState(_t: number) {
    this.groundMat.uniforms.uReveal!.value = 60;
    for (const p of PLOTS) {
      this.setPav(p.id, { rise: p.id === 'renB' ? 0 : 1, lit: 1.5, hot: 1.1, pad: 1 });
      if (this.domes[p.id]) this.setDome(p.id, p.id === 'renB' ? 0 : 0.5);
    }
    for (const m of this.mono) m.g.visible = false;
  }
  override draw(c: C, _f: Frame) {
    c.save(); c.shadowColor = 'rgba(2,6,20,0.95)'; c.shadowBlur = 50;
    c.font = `${0}px sans-serif`;
    lab(c, '11', 70, 330, 380, HEAVYW, BONE, { sp: 0 });
    lab(c, 'KINDS OF', 76, 480, 104, HEAVYW, EMB, { sp: 2 });
    lab(c, 'PROCESS', 76, 590, 104, HEAVYW, EMB, { sp: 2 });
    lab(c, 'LADYBIRD', 76, 710, 100, HEAVYW, BONE, { sp: 5 });
    c.restore();
  }
  override top(_c: C, _f: Frame) {}
  override post(_f: Frame): PostOverrides { return { bloom: 0.9, bloomThreshold: 0.75, vignette: 0.5, grain: 0.02, halation: 0.2, ca: 0.6 }; }
}
