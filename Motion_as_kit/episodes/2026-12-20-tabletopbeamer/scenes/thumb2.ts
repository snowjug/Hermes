// THUMB 2 (concept B, "fog of war"): the RPG mat at 48.55 s (the fog is rolling back around the miniatures), posed for a still with a darker fog,
// a harder light / dark edge and the headline on the black above the mat.
import type { Frame, PostOverrides } from '@engine/scene';
import Main from './main';
import { thumbPost, thumbB, POSE_B } from '@ep/tb_thumb';
import type { ProjState } from '@ep/tb_proj';

export default class Thumb2 extends Main {
  override camPath() { return []; }
  override state(t: number): ProjState {
    const S = super.state(t);
    S.fogAmt = 1; S.fogDark = 0.72;
    S.reveals = S.reveals.map(([x, z, r, k]) => [x, z, r * 1.3, k] as [number, number, number, number]);
    return S;
  }
  override mid(f: Frame, out: Parameters<Main['mid']>[1]) {
    this.camKeys = [{ t: 0, ...POSE_B }];
    super.mid({ ...f, t: 48.55 }, out);
  }
  override draw(c: CanvasRenderingContext2D, _f: Frame) { thumbB(c); }
  override post(_f: Frame): PostOverrides { return thumbPost(); }
}
