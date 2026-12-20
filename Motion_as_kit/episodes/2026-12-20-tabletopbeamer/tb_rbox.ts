// A rounded box: three.js's RoundedBoxGeometry (MIT) reduced to positions and normals (no UVs needed here), kept in the episode folder because Vite resolves
// 'three/examples/...' only from the app's own module graph. The bevel catches light on the edges so close-ups do not read as flat grey primitives.
import { BoxGeometry, Vector3 } from 'three';

export class RoundedBox extends BoxGeometry {
  constructor(width = 1, height = 1, depth = 1, segments = 2, radius = 0.1) {
    const total = segments * 2 + 1; // odd: a flat plane joins the rounded corners
    radius = Math.min(width / 2, height / 2, depth / 2, radius);
    super(1, 1, 1, total, total, total);
    const g2 = this.toNonIndexed();
    this.index = null;
    this.attributes.position = g2.attributes.position;
    this.attributes.normal = g2.attributes.normal;
    this.attributes.uv = g2.attributes.uv;
    const position = new Vector3(), normal = new Vector3();
    const box = new Vector3(width, height, depth).divideScalar(2).subScalar(radius);
    const pos = this.attributes.position!.array as Float32Array, nor = this.attributes.normal!.array as Float32Array;
    const half = 0.5 / total;
    for (let i = 0; i < pos.length; i += 3) {
      position.fromArray(pos, i);
      normal.copy(position);
      normal.x -= Math.sign(normal.x) * half; normal.y -= Math.sign(normal.y) * half; normal.z -= Math.sign(normal.z) * half;
      normal.normalize();
      pos[i] = box.x * Math.sign(position.x) + normal.x * radius;
      pos[i + 1] = box.y * Math.sign(position.y) + normal.y * radius;
      pos[i + 2] = box.z * Math.sign(position.z) + normal.z * radius;
      nor[i] = normal.x; nor[i + 1] = normal.y; nor[i + 2] = normal.z;
    }
  }
}
