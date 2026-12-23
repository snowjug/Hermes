/**
 * The parts of a render: [{ k, n0, n1 }] (frames n0..n1-1). A tail shorter than half a second (and than a full part) joins the part
 * before it: a 2-frame last part has no B-frame delay and the DTS jumps at the join (MISTAKES M75).
 */
export function partition(total, per, fps) {
  const parts = [];
  for (let n0 = 0, k = 0; n0 < total; n0 += per, k++) parts.push({ k, n0, n1: Math.min(total, n0 + per) });
  const tail = parts.at(-1);
  if (parts.length > 1 && tail.n1 - tail.n0 < Math.min(per, Math.ceil(fps / 2))) {
    parts.pop();
    parts.at(-1).n1 = tail.n1;
  }
  return parts;
}
