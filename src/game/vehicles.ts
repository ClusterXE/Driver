// Процедурные машины трафика, которых нет в паках: синий автобус и курьер на мотоцикле.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CarMesh } from "./assets";

const mats = new Map<number, THREE.MeshLambertMaterial>();
export const lam = (c: number) => mats.get(c) ?? mats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c)!;
const glows = new Map<number, THREE.MeshBasicMaterial>();
export const lit = (c: number) => glows.get(c) ?? glows.set(c, new THREE.MeshBasicMaterial({ color: c })).get(c)!;
const unit = new THREE.BoxGeometry(1, 1, 1);
const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 12).rotateZ(Math.PI / 2);

/** склеивает меши-потомки с общим материалом в один: меньше вызовов отрисовки */
export function mergeMeshes(g: THREE.Object3D, skip: THREE.Object3D[] = []) {
  const groups = new Map<THREE.Material, THREE.Mesh[]>();
  for (const c of g.children)
    if (c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh) && !skip.includes(c)) {
      const list = groups.get(c.material as THREE.Material);
      if (list) list.push(c);
      else groups.set(c.material as THREE.Material, [c]);
    }
  for (const [material, list] of groups) {
    if (list.length < 2) continue;
    const geo = mergeGeometries(list.map((m) => {
      m.updateMatrix();
      return (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    }));
    const merged = new THREE.Mesh(geo, material);
    merged.castShadow = list.some((m) => m.castShadow);
    merged.receiveShadow = true;
    g.remove(...list);
    g.add(merged);
  }
}

/** брусок с центром в (x, y, z) */
export function part(g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const q = new THREE.Mesh(unit, m);
  q.position.set(x, y, z);
  q.scale.set(sx, sy, sz);
  q.castShadow = true;
  g.add(q);
  return q;
}
export function wheel(g: THREE.Object3D, x: number, y: number, z: number, r: number, w: number) {
  const q = new THREE.Mesh(wheelGeo, lam(0x14161a));
  q.position.set(x, y, z);
  q.scale.set(w, r, r);
  g.add(q);
  return q;
}

function bus(): CarMesh {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const blue = lam(0x1f5fd0);
  part(body, blue, 0, 1.25, 0, 2.3, 1.3, 7.8);
  part(body, lam(0x12161c), 0, 2.3, 0, 2.24, 0.8, 7.6);
  for (let z = -3.7; z <= 3.7; z += 1.23) part(body, blue, 0, 2.3, z, 2.32, 0.82, 0.14);
  part(body, blue, 0, 2.9, 0, 2.3, 0.4, 7.8);
  part(body, lam(0xe9edf2), 0, 3.15, -0.6, 1.8, 0.18, 4.6);
  part(body, lit(0xfff2c0), -0.7, 0.95, 3.91, 0.45, 0.25, 0.05);
  part(body, lit(0xfff2c0), 0.7, 0.95, 3.91, 0.45, 0.25, 0.05);
  part(body, lit(0xffd36b), 0, 2.93, 3.91, 1.4, 0.24, 0.05);
  for (const s of [-1, 1]) part(body, lit(0xc02a2a), s * 0.8, 1.05, -3.91, 0.3, 0.45, 0.05);
  const wheels = [[-1.05, 2.5], [1.05, 2.5], [-1.05, -2.5], [1.05, -2.5]].map(([x, z]) => wheel(group, x, 0.55, z, 0.55, 0.35));
  mergeMeshes(body);
  return { group, body, wheels, front: [] };
}

function moto(): CarMesh {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const wheels = [wheel(group, 0, 0.45, 0.85, 0.45, 0.22), wheel(group, 0, 0.45, -0.85, 0.45, 0.22)];
  const yellow = lam(0xfacc15);
  part(body, lam(0x2b2f36), 0, 0.72, 0, 0.36, 0.34, 1.5);
  part(body, yellow, 0, 0.98, 0.35, 0.46, 0.34, 0.6);
  part(body, lam(0x2b2f36), 0, 1.25, 0.8, 0.9, 0.08, 0.08);
  part(body, lit(0xfff2c0), 0, 1.02, 0.95, 0.24, 0.2, 0.06);
  // водитель
  part(body, yellow, 0, 1.55, -0.1, 0.56, 0.75, 0.42);
  part(body, lam(0x111318), 0, 2.13, 0, 0.44, 0.42, 0.46);
  for (const s of [-0.18, 0.18]) part(body, lam(0x23272f), s, 1, -0.05, 0.2, 0.3, 0.75);
  // квадратный жёлтый короб
  part(body, yellow, 0, 1.6, -0.72, 0.85, 0.85, 0.72);
  part(body, lam(0x111318), 0, 1.6, -1.09, 0.45, 0.14, 0.03);
  mergeMeshes(body);
  return { group, body, wheels, front: [] };
}

/** половина длины сверх обычной легковой машины */
export const extraLength = (name: string) => (name === "bus" ? 2.2 : name === "moto" ? -0.7 : 0);
export const collisionOffsets = (name: string) => (name === "bus" ? [2.8, 0.95, -0.95, -2.8] : name === "moto" ? [0.3, -0.3] : [1.25, -1.25]);
export const procedural = (name: string): CarMesh | null => (name === "bus" ? bus() : name === "moto" ? moto() : null);
