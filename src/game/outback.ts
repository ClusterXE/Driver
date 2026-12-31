// Прокачка загорода: раллийная инфраструктура, зрители, поля подсолнухов, хутора и перелески.
import * as THREE from "three";
import type { City } from "./city";
import { COUNTRY, EDGES, height, isWater, onCarriageway, pointOn, rng } from "./map";

export function buildOutback(city: City) {
  const rand = rng(4242);
  const group = new THREE.Group();
  const spots = new Map<string, { geo: THREE.BufferGeometry; color: number; m: THREE.Matrix4[] }>();
  const d = new THREE.Object3D();
  const geos = {
    trunk: new THREE.CylinderGeometry(0.22, 0.3, 1.4, 6).translate(0, 0.7, 0),
    pine: new THREE.ConeGeometry(1.5, 3.6, 7).translate(0, 3, 0),
    crown: new THREE.IcosahedronGeometry(1.5, 0).translate(0, 2.7, 0),
    tyre: new THREE.TorusGeometry(0.48, 0.2, 6, 10).rotateX(Math.PI / 2),
    bale: new THREE.CylinderGeometry(0.75, 0.75, 1.3, 10).rotateZ(Math.PI / 2).translate(0, 0.75, 0),
    stem: new THREE.BoxGeometry(0.08, 1.1, 0.08).translate(0, 0.55, 0),
    bloom: new THREE.CylinderGeometry(0.34, 0.34, 0.1, 8).rotateX(Math.PI / 2.6).translate(0, 1.15, 0),
    box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    roof: new THREE.ConeGeometry(0.75, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
    head: new THREE.IcosahedronGeometry(0.22, 0).translate(0, 1.25, 0),
    body: new THREE.BoxGeometry(0.45, 0.75, 0.3).translate(0, 0.65, 0),
  };
  const add = (geo: keyof typeof geos, color: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, rot = 0) => {
    const key = `${geo}|${color}|${Math.floor(x / 90)}|${Math.floor(z / 90)}`;
    let s = spots.get(key);
    if (!s) spots.set(key, (s = { geo: geos[geo], color, m: [] }));
    d.position.set(x, height(x, z) + y, z);
    d.rotation.set(0, rot, 0);
    d.scale.set(sx, sy, sz);
    d.updateMatrix();
    s.m.push(d.matrix.clone());
  };
  const free = (x: number, z: number, r: number) =>
    x > COUNTRY.x0 + 6 && x < COUNTRY.x1 - 4 && z > COUNTRY.z0 + 4 && z < COUNTRY.z1 - 4 &&
    !isWater(x, z) && !onCarriageway(x, z, r + 1.5) && !city.world.hit(x, z, r);

  // вдоль грунтовых спецучастков: покрышки, ленты, стога и болельщики
  for (const e of EDGES) {
    if (!e.dirt) continue;
    for (let s = 6, i = 0; s < e.len - 6; s += 7, i++) {
      const p = pointOn(e, s);
      const side = i % 2 ? 1 : -1;
      const at = (off: number) => [p.x - p.dz * off * side, p.z + p.dx * off * side] as const;
      const [x, z] = at(7.2);
      if (!free(x, z, 0.7)) continue;
      if (i % 9 === 0) {
        for (let k = 0; k < 3; k++) add("tyre", k % 2 ? 0xf2f2f2 : 0xd5372c, x, 0.25 + k * 0.36, z);
      } else if (i % 9 === 3) {
        add("bale", 0xd9b04a, x, 0, z, 1, 1, 1, Math.atan2(p.dx, p.dz) + Math.PI / 2);
      } else if (i % 9 === 6) {
        for (let k = 0; k < 6; k++) {
          const [fx, fz] = at(7.6 + (k % 2) * 1.1);
          const px = fx + p.dx * (k - 3) * 0.8;
          const pz = fz + p.dz * (k - 3) * 0.8;
          if (!free(px, pz, 0.3)) continue;
          add("body", [0xd5372c, 0x2563eb, 0xf2c14e, 0x2f8f46, 0x9a3f96][(i + k) % 5], px, 0.1, pz);
          add("head", 0xf1c7a3, px, 0.1, pz);
        }
      }
    }
  }

  // перелески
  for (let i = 0; i < 260; i++) {
    const cx = COUNTRY.x0 + 20 + rand() * (COUNTRY.x1 - COUNTRY.x0 - 40);
    const cz = COUNTRY.z0 + 12 + rand() * (COUNTRY.z1 - COUNTRY.z0 - 24);
    for (let k = 0; k < 4; k++) {
      const x = cx + (rand() - 0.5) * 11;
      const z = cz + (rand() - 0.5) * 11;
      if (!free(x, z, 2.2)) continue;
      const s = 0.7 + rand() * 0.7;
      add("trunk", 0x6b4a2f, x, 0, z, s);
      if (i % 3) add("pine", rand() < 0.5 ? 0x2f6b3c : 0x3f7f45, x, 0, z, s);
      else add("crown", [0x7fa83a, 0xc98a2b, 0x5f9440][k % 3], x, 0, z, s);
    }
  }

  // поля подсолнухов
  for (const [fx, fz] of [[300, 60], [388, 36], [545, 45], [318, 205], [455, 135], [575, 160], [260, -105], [500, 250]])
    for (let i = 0; i < 11; i++)
      for (let j = 0; j < 8; j++) {
        const x = fx + i * 1.5 + rand() * 0.4;
        const z = fz + j * 1.9 + rand() * 0.4;
        if (!free(x, z, 0.5)) continue;
        add("stem", 0x4c7a2a, x, 0, z);
        add("bloom", 0xf4c020, x, 0, z, 0.8 + rand() * 0.4);
      }

  // хутора: дом, амбар, изгородь
  for (let i = 0, made = 0; i < 400 && made < 16; i++) {
    const x = COUNTRY.x0 + 30 + rand() * (COUNTRY.x1 - COUNTRY.x0 - 60);
    const z = COUNTRY.z0 + 20 + rand() * (COUNTRY.z1 - COUNTRY.z0 - 40);
    if (!free(x, z, 8)) continue;
    made++;
    const house = (dx: number, dz: number, w: number, h: number, wall: number, roof: number) => {
      add("box", wall, x + dx, 0, z + dz, w, h, w * 0.8);
      add("roof", roof, x + dx, h, z + dz, w * 1.15, h * 0.7, w * 0.95);
      add("box", 0x3a2a1c, x + dx, 0, z + dz + w * 0.4, 0.8, 1.4, 0.1);
      city.world.box(x + dx - w / 2, x + dx + w / 2, z + dz - w * 0.4, z + dz + w * 0.4);
    };
    house(-2.6, -1, 3.4, 2.4, [0xe8dcc4, 0xb9d3e0, 0xe2b98a][made % 3], [0x9a3b2f, 0x3f5d8a][made % 2]);
    house(3, 1, 2.8, 2, 0xa8432f, 0x5b4636);
    for (let k = -6; k <= 6; k += 1.5) {
      add("box", 0x8a6a45, x + k, 0, z + 5.2, 0.14, 0.9, 0.14);
      add("box", 0x8a6a45, x + k + 0.75, 0.55, z + 5.2, 1.5, 0.1, 0.08);
    }
    add("bale", 0xd9b04a, x + 6, 0, z - 2);
  }

  const mats = new Map<number, THREE.MeshLambertMaterial>();
  for (const s of spots.values()) {
    let mat = mats.get(s.color);
    if (!mat) mats.set(s.color, (mat = new THREE.MeshLambertMaterial({ color: s.color })));
    const mesh = new THREE.InstancedMesh(s.geo, mat, s.m.length);
    s.m.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}
