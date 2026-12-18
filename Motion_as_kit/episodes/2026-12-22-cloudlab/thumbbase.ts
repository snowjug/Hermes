// The thumbnail plates' shared state: the hook's camera on the golden cumulus, the voxel cloud fully grown, nothing else of the diorama.
import type { Frame, PostOverrides } from '@engine/scene';
import CloudVideo from './scenes/main';
import { V3, type CamKey } from '@ep/vox';

export default class ThumbBase extends CloudVideo {
  override shots(): CamKey[] {
    return [{ t: 0, p: V3(-22, 31, 66), l: V3(-22, 30.3, 0), f: 40.5, stop: true, roll: 0 }];
  }
  override covered(_t: number) { return false; }
  override rigAt(_t: number): [number, number, number] { return [3, 3, 0]; }
  override capFade(_t: number) { return 0; }
  override skyClouds(_t: number) { return 0.35; }
  override skyStars(_t: number) { return 0; }
  override flash(_t: number) { return 0; }
  override prepare(t: number) {
    super.prepare(t);
    const st = this.st;
    st.eroGrow = 1; st.scaGrow = 0; st.heat = 0; st.densK = 0; st.fam = st.fam.map(() => 0); st.orbs = st.orbs.map(() => 0);
    st.monScale = 0; st.drift = [0, 0]; st.swirl = 0; st.wind = 0; st.panel = 0;
  }
  override postX(_f: Frame): PostOverrides { return { fade: 0, flash: 0, zoom: 1, bloom: 0.45, vignette: 0.22, grain: 0.012, ca: 0.15 }; }
}
