// THUMB (concept A, "this fire isn't real"): the video's own set at 7.5 s (a token has just landed in a room and the fire followed it), posed for a still:
// a bigger fire, a brighter beam, the headline in the dark air above the board.
import type { Frame, PostOverrides } from '@engine/scene';
import Main from './main';
import { thumbPost, thumbA, POSE_A } from '@ep/tb_thumb';
import type { ProjState } from '@ep/tb_proj';

export default class Thumb extends Main {
  override camPath() { return []; }
  override state(t: number): ProjState {
    const S = super.state(t);
    S.fires = S.fires.map(([x, z, r, k]) => [x, z, r * 2.3, Math.min(1, k * 1.2)] as [number, number, number, number]);
    return S;
  }
  override mid(f: Frame, out: Parameters<Main['mid']>[1]) {
    this.camKeys = [{ t: 0, ...POSE_A }];
    super.mid({ ...f, t: 8.0 }, out);
  }
  override moveThings(t: number) {
    super.moveThings(t);
    this.Wd.fireLights[1]!.intensity *= 1.8;
    this.Wd.beamMat.uniforms.uInt!.value = 2.4;
    this.Wd.dustMat.uniforms.uInt!.value = 1.8;
  }
  override draw(c: CanvasRenderingContext2D, _f: Frame) { thumbA(c); }
  override post(_f: Frame): PostOverrides { return thumbPost(); }
}
