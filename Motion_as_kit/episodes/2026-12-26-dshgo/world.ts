// The two 3D sets of the DSH Go video: the tube office (desk, tube, phone on the couch, a second computer) and the hive board.
import * as THREE from 'three';
import { clamp, ease } from '@engine/util';
import { HEX } from '@engine/palette';
import * as T from '@ep/tubes';

const V = T.V;
const col = (h: string) => new THREE.Color(h);

export const MON = V(-9.4, 2.55, -0.5);
export const PHONE = V(8.0, 3.32, 0.25);
export const PC = V(19.2, 2.55, -0.6);

export interface Office {
  scene: THREE.Scene;
  tube: T.Tube;
  link: T.Tube;
  capsule: THREE.Group;
  back: THREE.Group;
  linkCaps: THREE.Group[];
  dust: (t: number) => void;
  lamp: THREE.Sprite;
  phoneGroup: THREE.Group;
}

export function buildOffice(renderer: THREE.WebGLRenderer, term: THREE.Texture, phoneTex: THREE.Texture, pcTex: THREE.Texture): Office {
  const env = T.makeEnv(renderer);
  const M = T.materials(env);
  const scene = new THREE.Scene();
  T.lights(scene);
  scene.fog = new THREE.Fog(col(HEX.ink), 26, 52);

  // the wall (Lambert: it fills the frame, PBR is not needed)
  const wood = T.woodTexture(5, 8, [52, 32, 20]);
  wood.repeat.set(4, 1.3);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 26), new THREE.MeshLambertMaterial({ map: wood }));
  wall.position.set(4, 5, -3.7); scene.add(wall);
  const extras = T.makeWall(M, -22, 30);
  extras.children[0]!.visible = false;
  scene.add(extras);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 14), new THREE.MeshLambertMaterial({ color: col('#160E08') }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(4, -2.7, 2); scene.add(floor);

  // station A: the desk and the computer
  const deskWood = T.woodTexture(9, 5, [92, 56, 32]);
  const desk = T.makeDesk(M, deskWood); desk.position.set(-9.2, 0, 0); scene.add(desk);
  const mon = T.makeMonitor(term, M, 5.5, 3.45); mon.position.copy(MON); scene.add(mon);

  // station B: the phone in its cradle on a side table, cushions behind
  const table = new THREE.Mesh(T.slab(4.6, 0.3, 2.4, 0.12), M.brassDull); table.rotation.x = 0; table.position.set(8, -0.15, 0.2); scene.add(table);
  const cradle = T.makeCradle(M, 3.2); cradle.position.set(8, 0, 0.15); scene.add(cradle);
  const phoneGroup = T.makePhone(phoneTex, M, 2.6, 5.45); phoneGroup.position.copy(PHONE); scene.add(phoneGroup);
  const cush = T.makeCushions(M); cush.position.set(8.4, -0.6, -0.7); scene.add(cush);

  // station C: the second computer (SSH / pairing)
  const pcDesk = T.makeDesk(M, deskWood); pcDesk.position.set(19.2, 0, 0); pcDesk.scale.set(0.85, 1, 0.9); scene.add(pcDesk);
  const pc = T.makeMonitor(pcTex, M, 4.9, 3.2); pc.position.copy(PC); scene.add(pc);
  const tower = new THREE.Mesh(T.slab(1.4, 2.8, 2.2, 0.16), M.black); tower.position.set(22.9, 1.4, -0.6); scene.add(tower);
  for (let i = 0; i < 3; i++) {
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: col(i === 0 ? HEX.acid : HEX.signal) }));
    led.position.set(22.55 + i * 0.22, 2.45, 0.52); scene.add(led);
  }

  // the tube: computer -> over the wall -> down to the phone
  const tube = T.makeTube([V(-6.35, 3.35, -0.45), V(-5.6, 5.35, -1.1), V(-2.6, 6.15, -1.9), V(0.6, 5.05, -2.1), V(3.5, 6.2, -1.6), V(5.45, 6.45, -0.8), V(5.95, 4.8, 0.2)], M, { r: 0.44, every: 2.3 });
  scene.add(tube.group);
  const link = T.makeTube([V(9.0, 4.6, -0.45), V(11.4, 6.2, -1.2), V(13.6, 5.3, -2.0), V(16.0, 6.0, -1.4), V(16.6, 3.5, -0.6)], M, { r: 0.3, every: 2.0 });
  scene.add(link.group);

  const capsule = T.makeCapsule(M); scene.add(capsule);
  const back = T.makeCapsule(M, M.green); scene.add(back);
  const linkCaps = [0, 1].map(() => { const c = T.makeCapsule(M); c.scale.setScalar(0.72); c.visible = false; scene.add(c); return c; });

  // lamp pools
  const lampA = T.glow('#FFB865', 7.5, 0.3); lampA.position.set(-13.0, 6.3, -2.6); scene.add(lampA);
  const lampB = T.glow('#FFB865', 7.0, 0.24); lampB.position.set(12.3, 6.0, -2.4); scene.add(lampB);
  const lamp = T.glow('#FFC877', 3.2, 0.0); lamp.position.set(8, 5.4, 1.2); scene.add(lamp);
  const dust = T.makeDust(260, -18, 26); scene.add(dust.pts);
  return { scene, tube, link, capsule, back, linkCaps, dust: dust.update, lamp, phoneGroup };
}

export interface HiveCell { id: string; x: number; y: number; cluster: number }
export const CLUSTERS = [
  { name: 'This Phone', x: -0.4, y: -2.35, label: [2.4, -1.35] as [number, number] },
  { name: 'Workstation PC', x: -6.0, y: 0.9, label: [0, -2.05] as [number, number] },
  { name: 'Linux', x: 0.3, y: 2.6, label: [2.7, 0.55] as [number, number] },
  { name: 'MacBook Pro', x: 5.9, y: -0.7, label: [0, -2.05] as [number, number] },
];
const R = 0.78;
const hexPos = (q: number, r: number): [number, number] => [Math.sqrt(3) * R * (q + r / 2) * 1.03, 1.5 * R * r * 1.03];
export const CELLS: HiveCell[] = (() => {
  const out: HiveCell[] = [];
  const add = (cluster: number, ids: string[], at: [number, number][]) => {
    ids.forEach((id, i) => { const [hx, hy] = hexPos(at[i]![0], at[i]![1]); out.push({ id, cluster, x: CLUSTERS[cluster]!.x + hx, y: CLUSTERS[cluster]!.y + hy }); });
  };
  add(0, ['dsh', 'codex', 'pi'], [[0, 0], [1, 0], [0, -1]]);
  add(1, ['claude', 'claude', 'qwen', 'opencode', 'codex'], [[-0.5, 1], [0.5, 1], [1.5, -0.0], [-1, 0], [0, 0]]);
  add(2, ['codex', 'dsh', 'gemini'], [[0, 0], [1, 0], [0, 1]]);
  add(3, ['agy', 'gemini', 'goose', 'pi', 'claude'], [[-0.5, 1], [0.5, 1], [1.5, 0], [-1, 0], [0, 0]]);
  return out;
})();
export const HIVE_WORKING = new Set([1, 4, 7, 9, 12]);

export interface Hive {
  scene: THREE.Scene;
  tiles: THREE.Group[];
  links: T.Tube[];
  caps: THREE.Group[];
  halo: THREE.Sprite[];
}

export function buildHive(renderer: THREE.WebGLRenderer): Hive {
  const env = T.makeEnv(renderer);
  const M = T.materials(env, '#FFE1AE');
  const scene = new THREE.Scene();
  T.lights(scene, '#FFE3BD', '#8FD0C4');
  const wood = T.woodTexture(21, 10, [40, 25, 16]);
  wood.repeat.set(2.6, 1.5);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(36, 20), new THREE.MeshLambertMaterial({ map: wood }));
  board.position.z = -1.2; scene.add(board);
  const face = new THREE.MeshStandardMaterial({ color: col('#3A2A1D'), metalness: 0.15, roughness: 0.55, envMap: env, envMapIntensity: 0.55 });
  const tiles = CELLS.map((c, i) => {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(T.hexGeo(R * 0.99, 0.36), M.brass); g.add(rim);
    const top = new THREE.Mesh(T.hexGeo(R * 0.82, 0.5), face); g.add(top);
    g.position.set(c.x, c.y, 0); g.userData.i = i; scene.add(g);
    return g;
  });
  const link = (pts: [number, number, number][]) => { const t = T.makeTube(pts.map((p) => V(...p)), M, { r: 0.16, every: 1.6, rails: false }); scene.add(t.group); return t; };
  // each tube ends behind the middle of a tile in the cluster it joins
  const links = [
    link([[-0.4, -2.35, -0.4], [-3.0, -0.9, 0.55], [-3.91, 0.9, -0.4]]),
    link([[0.99, -2.35, -0.4], [2.8, -0.6, 0.6], [4.51, -0.7, -0.4]]),
    link([[-0.4, -2.35, -0.4], [-0.35, 0.45, 0.65], [0.3, 2.6, -0.4]]),
    link([[-4.61, 2.1, -0.4], [-2.4, 3.4, 0.55], [0.3, 2.6, -0.4]]),
    link([[1.69, 2.6, -0.4], [3.9, 2.2, 0.6], [5.9, 0.5, -0.4]]),
  ];
  const caps = links.map(() => { const c = T.makeCapsule(M); c.scale.setScalar(0.5); c.visible = false; scene.add(c); return c; });
  const halo = CELLS.map((c) => { const s = T.glow(HEX.signal, 2.3, 0); s.position.set(c.x, c.y, 0.4); scene.add(s); return s; });
  for (const [x, y] of [[-11, 6], [11, -5]] as const) { const s = T.glow('#FFB865', 9, 0.22); s.position.set(x, y, -0.6); scene.add(s); }
  return { scene, tiles, links, caps, halo };
}

/** tiles drop into place from `at` (cluster by cluster) */
export function updateHive(h: Hive, t: number, inAt: number[], workAt: number) {
  CELLS.forEach((c, i) => {
    const k = clamp((t - inAt[c.cluster]! - 0.05 * (i % 6)) / 0.45);
    const g = h.tiles[i]!;
    const e = k <= 0 ? 0 : ease.outBack(k);
    g.visible = k > 0;
    g.scale.setScalar(Math.max(0.001, e));
    g.position.set(c.x, c.y + (1 - e) * 1.2, (1 - e) * 2 + 0.05 * Math.sin(t * 1.3 + i));
    const work = HIVE_WORKING.has(i) && t > workAt ? 0.34 + 0.16 * Math.sin(t * 3.1 + i) : 0;
    (h.halo[i]!.material as THREE.SpriteMaterial).opacity = work * k;
  });
  h.links.forEach((l, i) => { l.group.visible = t > Math.max(...inAt) - 0.3 + i * 0.08; });
}

export function hopHive(h: Hive, t: number, from: number, to: number) {
  h.caps.forEach((c, i) => {
    const period = 1.25, start = from + i * 0.21;
    const u = ((t - start) / period) % 2;
    c.visible = t > start && t < to;
    if (!c.visible) return;
    const dir = u < 1 ? 1 : -1;
    T.onCurve(c, h.links[i]!.curve, ease.inOutCubic(dir === 1 ? u : 2 - u), dir);
  });
}
