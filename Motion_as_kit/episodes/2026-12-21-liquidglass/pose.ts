// pose.ts: partial-keyframe poses for the 3D cards (a key leaves out the fields it does not change; its ease shapes the move that ARRIVES at it).
import { ease, clamp, lerp } from '@engine/util';

export interface Pose { x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number; vis: boolean; glow: number; alpha: number }
export const P0: Pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, vis: true, glow: 0, alpha: 1 };
export type PK = [number, Partial<Pose>, ((x: number) => number)?];
export const eIO = ease.inOutCubic, eO = ease.outCubic, eOB = (x: number) => ease.outBack(x, 1.4), eOQ = ease.outQuart;

export function poseAt(t: number, ks: PK[]): Pose {
  let prev: Pose = { ...P0, ...ks[0]![1] };
  if (t <= ks[0]![0]) return prev;
  for (let i = 1; i < ks.length; i++) {
    const [tk, p, fn] = ks[i]!;
    const next: Pose = { ...prev, ...p };
    if (t <= tk) {
      const t0 = ks[i - 1]![0], u = (fn ?? eIO)(clamp((t - t0) / Math.max(1e-6, tk - t0)));
      const o: Record<string, number | boolean> = {};
      for (const k of Object.keys(P0) as (keyof Pose)[]) o[k] = k === 'vis' ? (u < 1 ? prev.vis : next.vis) : lerp(prev[k] as number, next[k] as number, u);
      return o as unknown as Pose;
    }
    prev = next;
  }
  return prev;
}
export function sortKeys(ks: PK[]) { return ks.sort((a, b) => a[0] - b[0]); }
