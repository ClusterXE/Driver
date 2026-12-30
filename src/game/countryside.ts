// Загородные достопримечательности: поля, фермы, замок, автокинотеатр, пасека, карьер и т.д.
// Каждое место само ищет свободную площадку рядом с желаемой точкой, чтобы не лезть на дорогу.
import * as THREE from "three";
import { GROUND, NO_TEX } from "./assets";
import { Builder, rgb } from "./builder";
import type { City } from "./city";
import { signBoard } from "./decor";
import { EDGES, RAIL_X, RIVER, height, isRoad, isWater, rng } from "./map";
import { project } from "./nav";

const LIT = NO_TEX + 64;

export function buildCountryside(city: City) {
  const group = new THREE.Group();
  const b = new Builder();
  const world = city.world;
  const rand = rng(515151);
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  const anim: ((t: number) => void)[] = [];

  const clear = (x: number, z: number, hw: number, hd: number) => {
    if (x - hw < 204 || x + hw > 700) return false;
    if (world.overlaps(x - hw, x + hw, z - hd, z + hd)) return false;
    for (let px = x - hw; px <= x + hw + 0.01; px += Math.max(2, hw / 3))
      for (let pz = z - hd; pz <= z + hd + 0.01; pz += Math.max(2, hd / 3)) {
        if (isRoad(px, pz) || isWater(px, pz) || Math.abs(px - RAIL_X) < 6) return false;
        if (pz > RIVER.z0 - 2 && pz < RIVER.z1 + 2) return false;
        const pr = project({ x: px, z: pz });
        if (pr.dist < (EDGES[pr.edge].kind === "road" ? 8 : 6)) return false;
      }
    return true;
  };

  const reserved: number[][] = [];
  /** временные препятствия: природа не сажается на площадки, после этого они снимаются */
  const guards: ReturnType<typeof world.box>[] = [];
  const taken = (x: number, z: number, hw: number, hd: number) => reserved.some(([a, c, d, e]) => x + hw > a && x - hw < c && z + hd > d && z - hd < e);
  /** ближайшая свободная площадка по спирали */
  const place = (x: number, z: number, hw: number, hd: number, make: (x: number, z: number) => void) => {
    for (let r = 0; r <= 90; r += 5)
      for (let k = 0; k < (r ? 14 : 1); k++) {
        const a = (k / 14) * Math.PI * 2;
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        if (taken(px, pz, hw, hd) || !clear(px, pz, hw + 1, hd + 1)) continue;
        make(px, pz);
        reserved.push([px - hw, px + hw, pz - hd, pz + hd]);
        guards.push(world.box(px - hw, px + hw, pz - hd, pz + hd));
        return;
      }
  };
  const solid = (x: number, z: number, hw: number, hd: number) => void world.box(x - hw, x + hw, z - hd, z + hd);
  const sign = (text: string, color: string, x: number, z: number) => {
    const s = signBoard(text, color, "", 5);
    s.position.set(x, height(x, z), z);
    s.rotation.y = Math.PI / 4;
    group.add(s);
  };
  const field = (x: number, z: number, w: number, d: number, soil: number) => b.flat(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0.12, rgb(soil).map((v) => v * 2.1) as [number, number, number], GROUND.gravel);
  const fence = (x: number, z: number, w: number, d: number, c = 0xa16207) => {
    for (let px = -w / 2; px <= w / 2; px += 2) for (const s of [-d / 2, d / 2]) b.box(x + px, 0, z + s, 0.18, 0.9, 0.18, rgb(c));
    for (let pz = -d / 2; pz <= d / 2; pz += 2) for (const s of [-w / 2, w / 2]) b.box(x + s, 0, z + pz, 0.18, 0.9, 0.18, rgb(c));
    for (const s of [-d / 2, d / 2]) b.box(x, 0.6, z + s, w, 0.1, 0.1, rgb(c));
    for (const s of [-w / 2, w / 2]) b.box(x + s, 0.6, z, 0.1, 0.1, d, rgb(c));
  };

  // лавандовые поля
  place(236, 62, 13, 10, (x, z) => {
    field(x, z, 26, 20, 0x8a6a52);
    for (let i = -12; i <= 12; i += 2.2)
      for (let j = -9; j <= 9; j += 1.2) b.cone(x + i, 0.1, z + j, 0.7, 0.8 + rand() * 0.3, 5, rgb(pick([0x8b5cf6, 0xa78bfa, 0x7c3aed])));
    sign("ЛАВАНДА", "#6d28d9", x + 11, z + 9);
  });
  // подсолнухи
  place(266, 92, 12, 11, (x, z) => {
    field(x, z, 24, 22, 0x7c5a3a);
    for (let i = -11; i <= 11; i += 2)
      for (let j = -10; j <= 10; j += 2) {
        const h = 1.2 + rand() * 0.6;
        b.box(x + i, 0, z + j, 0.12, h, 0.12, rgb(0x3f7d20));
        b.box(x + i, h, z + j, 0.8, 0.8, 0.22, rgb(0xfacc15), NO_TEX, 0.78);
        b.box(x + i + 0.08, h + 0.25, z + j + 0.08, 0.34, 0.34, 0.24, rgb(0x713f12), NO_TEX, 0.78);
      }
  });
  // виноградник с домиком винодела
  place(452, -4, 14, 8, (x, z) => {
    field(x, z, 28, 16, 0x9a7b4f);
    for (let j = -7; j <= 3; j += 2.5)
      for (let i = -13; i <= 13; i += 1.6) {
        b.box(x + i, 0, z + j, 0.14, 1.1, 0.14, rgb(0x6d4729));
        b.box(x + i, 0.7, z + j, 1.3, 0.6, 0.55, rgb(pick([0x3f7d20, 0x4d9221, 0x6b21a8])));
      }
    b.box(x + 9, 0, z + 5.6, 5, 2.8, 3.6, rgb(0xf5e6c8));
    b.cone(x + 9, 2.8, z + 5.6, 4, 1.8, 4, rgb(0x9f3a2c));
    solid(x + 9, z + 5.6, 2.5, 1.8);
  });
  // тыквенная грядка
  place(400, 122, 9, 8, (x, z) => {
    field(x, z, 18, 16, 0x6b4a32);
    for (let i = 0; i < 46; i++) {
      const px = x - 8 + rand() * 16;
      const pz = z - 7 + rand() * 14;
      const s = 0.6 + rand() * 0.9;
      b.box(px, 0.1, pz, s, s * 0.7, s, rgb(0xf97316));
      b.box(px, 0.1, pz, s * 0.72, s * 0.74, s * 1.12, rgb(0xea580c));
      b.box(px, 0.1 + s * 0.7, pz, 0.14, 0.3, 0.14, rgb(0x3f6212));
    }
  });
  // пастбище: коровы и овцы
  place(306, -4, 14, 9, (x, z) => {
    fence(x, z, 28, 18);
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const cow = i < 6;
      const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
      const add = (c: number, px: number, py: number, pz: number, sx: number, sy: number, sz: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), lam(c));
        m.position.set(px, py, pz);
        m.castShadow = true;
        g.add(m);
        return m;
      };
      add(cow ? 0xf8fafc : 0xe7e5e4, 0, 0.95, 0, cow ? 0.9 : 0.85, cow ? 0.85 : 0.8, cow ? 1.7 : 1.2);
      if (cow) add(0x1f2937, 0.02, 1.1, -0.2, 0.94, 0.5, 0.6);
      const head = add(cow ? 0xf8fafc : 0x292524, 0, 1.15, cow ? 1.1 : 0.8, 0.5, 0.5, 0.55);
      for (const sx of [-0.3, 0.3]) for (const sz of [-0.5, 0.5]) add(0x44403c, sx, 0.28, sz * (cow ? 1 : 0.75), 0.18, 0.56, 0.18);
      const bx = x - 12 + rand() * 24;
      const bz = z - 7 + rand() * 14;
      g.position.set(bx, height(bx, bz) + 0.1, bz);
      g.rotation.y = rand() * 6.28;
      group.add(g);
      const phase = rand() * 9;
      anim.push((t) => (head.position.y = 1.15 - Math.max(0, Math.sin(t * 0.7 + phase)) * 0.55));
    }
    solid(x, z, 14, 9);
  });
  // руины замка
  place(372, -2, 11, 10, (x, z) => {
    const stone = () => rgb(pick([0x9ca3af, 0x8b929c, 0xa8a29e]));
    for (const [dx, dz, h] of [[-8, -7, 10], [8, -7, 7], [-8, 7, 6], [8, 7, 3]]) {
      b.box(x + dx, 0, z + dz, 4, h, 4, stone(), GROUND.stone);
      for (const a of [-1.4, 1.4]) for (const c of [-1.4, 1.4]) b.box(x + dx + a, h, z + dz + c, 1, 0.8, 1, stone(), GROUND.stone);
      solid(x + dx, z + dz, 2, 2);
    }
    for (let i = -6; i <= 6; i += 2) {
      b.box(x + i, 0, z - 7, 2, 2.5 + rand() * 3, 1.2, stone(), GROUND.stone);
      b.box(x - 8, 0, z + i * 0.8, 1.2, 1.5 + rand() * 3, 1.8, stone(), GROUND.stone);
    }
    solid(x, z - 7, 6, 0.7);
    solid(x - 8, z, 0.7, 5);
    b.box(x - 8, 10, z - 7, 0.15, 3, 0.15, rgb(0x57534e));
    b.box(x - 7, 12, z - 7, 1.9, 0.9, 0.1, rgb(0xdc2626));
    sign("ЗАМОК", "#44403c", x + 7, z + 10);
  });
  // автокинотеатр: экран «играет» ночью
  place(500, 48, 12, 9, (x, z) => {
    b.flat(x - 12, x + 12, z - 9, z + 9, 0.12, rgb(0x4b5563), GROUND.asphalt);
    for (const dx of [-7, 7]) b.box(x + dx, 0, z - 8, 0.5, 4, 0.5, rgb(0x334155));
    b.box(x, 3.4, z - 8, 16, 7, 0.4, rgb(0x1f2937));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(15, 6.2), new THREE.MeshBasicMaterial({ color: 0x60a5fa }));
    screen.position.set(x, 7, z - 7.75);
    group.add(screen);
    anim.push((t) => (screen.material.color.setHSL((Math.floor(t / 2.5) * 0.17) % 1, 0.6, 0.55 + Math.sin(t * 9) * 0.06)));
    for (let i = -8; i <= 8; i += 4)
      for (const dz of [-1, 4]) {
        const c = rgb(pick([0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xf8fafc]));
        b.box(x + i, 0.3, z + dz, 1.6, 0.7, 3, c);
        b.box(x + i, 1, z + dz - 0.2, 1.4, 0.6, 1.5, rgb(0x33475b));
      }
    solid(x, z, 10, 6);
    solid(x, z - 8, 8, 0.5);
  });
  // придорожное кафе с гигантским пончиком
  place(248, -10, 7, 5, (x, z) => {
    b.box(x, 0, z, 10, 3.2, 6, rgb(0xfef3c7));
    b.box(x, 3.2, z, 10.4, 0.4, 6.4, rgb(0xdc2626));
    b.box(x, 0.8, z + 3.05, 8, 1.6, 0.1, rgb(0xfde68a), LIT);
    b.box(x, 3.6, z, 0.4, 3, 0.4, rgb(0x64748b));
    const donut = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.8, 10, 24), new THREE.MeshLambertMaterial({ color: 0xf472b6 }));
    donut.position.set(x, 8.2, z);
    group.add(donut);
    anim.push((t) => (donut.rotation.y = t * 0.8));
    solid(x, z, 5, 3);
    sign("24 ЧАСА", "#b91c1c", x + 6.5, z + 4);
  });
  // пасека
  place(586, 36, 7, 6, (x, z) => {
    for (let i = -4; i <= 4; i += 4)
      for (let j = -3; j <= 3; j += 3) {
        b.box(x + i, 0.4, z + j, 1.3, 1.2, 1.1, rgb(pick([0xfacc15, 0x38bdf8, 0xfb923c])));
        b.cone(x + i, 1.6, z + j, 1.1, 0.5, 4, rgb(0x92400e));
        for (const s of [-0.5, 0.5]) b.box(x + i + s, 0, z + j, 0.14, 0.4, 0.7, rgb(0x57534e));
      }
    const bee = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.16, 0.24), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }), 30);
    bee.frustumCulled = false;
    group.add(bee);
    const d = new THREE.Object3D();
    anim.push((t) => {
      for (let i = 0; i < 30; i++) {
        d.position.set(x + Math.sin(t * 1.7 + i * 2.1) * 5, 1.8 + Math.sin(t * 4 + i) * 0.6, z + Math.cos(t * 1.3 + i * 1.3) * 4);
        d.updateMatrix();
        bee.setMatrixAt(i, d.matrix);
      }
      bee.instanceMatrix.needsUpdate = true;
    });
  });
  // карьер с экскаватором
  place(608, 140, 10, 8, (x, z) => {
    field(x, z, 20, 16, 0xa8a29e);
    for (let i = 0; i < 9; i++) {
      const px = x - 8 + rand() * 8;
      const pz = z - 6 + rand() * 12;
      b.cone(px, 0, pz, 1.5 + rand() * 2, 1.4 + rand() * 2.4, 6, rgb(pick([0x78716c, 0xd6d3d1, 0xb45309])));
    }
    b.box(x + 4, 0, z, 4.2, 0.9, 3, rgb(0x1f2937));
    b.box(x + 4, 0.9, z, 3.4, 1.8, 2.6, rgb(0xfbbf24));
    const arm = new THREE.Group();
    const m = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    const a1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 0.5), m);
    a1.position.x = -2.3;
    const bucket = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 1.4), m);
    bucket.position.set(-4.8, -0.7, 0);
    arm.add(a1, bucket);
    arm.position.set(x + 2.4, 2.6, z);
    group.add(arm);
    anim.push((t) => (arm.rotation.z = Math.sin(t * 0.8) * 0.35));
    solid(x, z, 9, 7);
  });
  // лесопилка
  place(336, 132, 9, 7, (x, z) => {
    b.box(x - 3, 0, z, 8, 3.4, 6, rgb(0x92633c), GROUND.wood);
    b.cone(x - 3, 3.4, z, 6, 2.4, 4, rgb(0x5b3a22));
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 4 - k; i++) b.box(x + 5, k * 0.7, z - 2.2 + i * 0.75 + k * 0.37, 6, 0.65, 0.65, rgb(k % 2 ? 0x8b5a2b : 0xa9713d), GROUND.wood);
    solid(x - 3, z, 4, 3);
    solid(x + 5, z - 1, 3, 2);
  });
  // пляж на озере
  place(540, 40, 8, 5, (x, z) => {
    b.flat(x - 8, x + 8, z - 5, z + 5, 0.13, rgb(0xfde3a7), GROUND.gravel);
    for (let i = -6; i <= 6; i += 4) {
      const c = pick([0xef4444, 0x0ea5e9, 0xfacc15, 0xec4899]);
      b.box(x + i, 0, z - 1, 0.14, 2, 0.14, rgb(0xf8fafc));
      b.cone(x + i, 1.7, z - 1, 1.7, 0.8, 8, rgb(c), rgb(0xffffff));
      b.box(x + i, 0.14, z + 2, 1.1, 0.1, 2.2, rgb(c));
    }
  });
  // грунтовый автодром с флажками и покрышками
  place(486, 142, 15, 9, (x, z) => {
    field(x, z, 30, 18, 0xb0825a);
    for (let k = 0; k < 34; k++) {
      const a = (k / 34) * Math.PI * 2;
      for (const [rx, rz] of [[14, 8], [7, 3]]) b.box(x + Math.cos(a) * rx, 0.1, z + Math.sin(a) * rz, 0.9, 0.5, 0.9, rgb(k % 2 ? 0x111827 : 0xf8fafc), NO_TEX, -a);
    }
    for (let i = -12; i <= 12; i += 4) b.box(x + i, 3, z - 9, 1.6, 0.9, 0.1, rgb(pick([0xef4444, 0xfacc15, 0x22c55e])));
    b.box(x, 3.9, z - 9, 28, 0.08, 0.08, rgb(0x334155));
  });
  // водяная башня и силосы у фермы
  place(364, 26, 6, 4, (x, z) => {
    for (const dx of [-3, 1.5]) {
      b.box(x + dx, 0, z, 3.6, 8, 3.6, rgb(0xcbd5e1));
      b.cone(x + dx, 8, z, 2.6, 1.8, 8, rgb(0xdc2626));
      solid(x + dx, z, 1.8, 1.8);
    }
  });
  const mesh = (geo: THREE.BufferGeometry, c: number, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: c }));
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const pine = (x: number, z: number, s = 1) => {
    b.box(x, 0, z, 0.4 * s, s, 0.4 * s, rgb(0x6d4729));
    for (let k = 0; k < 3; k++) b.cone(x, s * (0.8 + k * 0.9), z, s * (1.6 - k * 0.4), s * 1.5, 7, rgb([0x1f6f43, 0x2b8a52, 0x3aa563][k]));
  };

  // ветропарк с крутящимися лопастями
  place(232, 130, 13, 8, (x, z) => {
    for (const [dx, dz] of [[-9, 0], [0, -4], [9, 2]]) {
      b.box(x + dx, 0, z + dz, 0.7, 11, 0.7, rgb(0xf1f5f9));
      solid(x + dx, z + dz, 0.6, 0.6);
      const rotor = new THREE.Group();
      rotor.position.set(x + dx, 11, z + dz + 0.6);
      for (let k = 0; k < 3; k++) {
        const arm = new THREE.Group();
        arm.rotation.z = (k * Math.PI * 2) / 3;
        mesh(new THREE.BoxGeometry(0.5, 5, 0.12), 0xf8fafc, 0, 2.5, 0, arm);
        rotor.add(arm);
      }
      group.add(rotor);
      anim.push((t) => (rotor.rotation.z = t * 1.6 + dx));
    }
  });
  // лесное озеро с пирсом и лодками
  place(560, 100, 12, 9, (x, z) => {
    b.flat(x - 10, x + 10, z - 7, z + 7, 0.12, rgb(0xfde3a7), GROUND.gravel);
    b.flat(x - 9, x + 9, z - 6, z + 6, 0.16, rgb(0x2f8fc0));
    for (let k = 0; k < 7; k++) b.box(x - 6 + k * 0.1, 0.2, z + 6 - k, 2, 0.18, 0.85, rgb(0x9a6b4a), GROUND.wood);
    for (const [dx, dz, c] of [[-3, -1, 0xdc2626], [4, 2, 0xfacc15], [2, -3, 0xf8fafc]]) {
      const boat = new THREE.Group();
      mesh(new THREE.BoxGeometry(2.4, 0.45, 1.1), c, 0, 0, 0, boat);
      mesh(new THREE.BoxGeometry(0.5, 0.8, 0.4), 0x1d4ed8, 0, 0.55, 0, boat);
      group.add(boat);
      anim.push((t) => {
        boat.position.set(x + dx + Math.sin(t * 0.3 + dz) * 1.4, 0.4 + Math.sin(t * 2 + dx) * 0.08, z + dz + Math.cos(t * 0.25 + dx));
        boat.rotation.y = Math.sin(t * 0.2 + dx) * 0.8;
      });
    }
    for (let i = 0; i < 12; i++) pine(x - 11 + rand() * 3, z - 8 + rand() * 16, 0.8 + rand() * 0.4);
    solid(x, z, 9, 6);
  });
  // деревянная церковь с погостом
  place(520, 108, 8, 7, (x, z) => {
    b.box(x, 0, z, 6, 4, 4.4, rgb(0xb7813f), GROUND.wood);
    for (let k = 0; k < 4; k++) b.box(x, 4 + k * 0.4, z, 6.4, 0.42, 4.6 * (1 - k * 0.25), rgb(0x334155));
    b.box(x - 4, 0, z, 2.4, 7, 2.4, rgb(0xa16a32), GROUND.wood);
    b.cone(x - 4, 7, z, 1.9, 2.6, 8, rgb(0x0f766e));
    mesh(new THREE.SphereGeometry(0.55, 10, 8), 0xfbbf24, x - 4, 10, z);
    for (let k = 0; k < 6; k++) b.box(x - 2 + k * 1.3, 0, z + 5, 0.55, 0.9, 0.2, rgb(0x9ca3af), GROUND.stone);
    solid(x - 1, z, 4.5, 2.4);
  });
  // конный манеж
  place(404, 40, 10, 8, (x, z) => {
    fence(x, z, 20, 16, 0xf8fafc);
    for (let i = 0; i < 4; i++) {
      const horse = new THREE.Group();
      const c = pick([0x7c4a2d, 0x1f2937, 0xd6b38a, 0xf5f5f4]);
      mesh(new THREE.BoxGeometry(0.7, 0.8, 1.8), c, 0, 1.3, 0, horse);
      mesh(new THREE.BoxGeometry(0.4, 1, 0.45), c, 0, 1.9, 0.9, horse);
      mesh(new THREE.BoxGeometry(0.4, 0.4, 0.8), c, 0, 2.4, 1.15, horse);
      for (const sx of [-0.25, 0.25]) for (const sz of [-0.65, 0.65]) mesh(new THREE.BoxGeometry(0.16, 0.95, 0.16), c, sx, 0.47, sz, horse);
      group.add(horse);
      anim.push((t) => {
        const a = t * 0.45 + (i * Math.PI) / 2;
        horse.position.set(x + Math.cos(a) * 6.5, Math.abs(Math.sin(t * 6 + i)) * 0.22, z + Math.sin(a) * 4.5);
        horse.rotation.y = Math.atan2(-Math.sin(a) * 6.5, Math.cos(a) * 4.5);
      });
    }
    solid(x, z, 10, 8);
  });
  // палаточный фестиваль с костром
  place(300, 120, 10, 8, (x, z) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.cone(x + Math.cos(a) * 6.5, 0.1, z + Math.sin(a) * 5, 1.8, 2, 4, rgb(pick([0xf43f5e, 0x22d3ee, 0xfacc15, 0x8b5cf6, 0x22c55e])), rgb(0xf8fafc));
    }
    for (let i = 0; i < 6; i++) b.box(x + Math.cos(i) * 0.7, 0.1, z + Math.sin(i) * 0.7, 0.9, 0.25, 0.25, rgb(0x57534e), NO_TEX, -i);
    const fire = mesh(new THREE.ConeGeometry(0.6, 1.6, 6), 0xf97316, x, 1, z);
    (fire as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    anim.push((t) => fire.scale.set(1, 0.8 + Math.abs(Math.sin(t * 7)) * 0.6, 1));
    solid(x, z, 8, 6);
  });
  // солнечная ферма
  place(590, 70, 9, 8, (x, z) => {
    for (let i = -6; i <= 6; i += 4)
      for (let j = -5; j <= 5; j += 3.4) {
        b.box(x + i, 0, z + j, 0.2, 0.9, 0.2, rgb(0x94a3b8));
        b.box(x + i, 0.9, z + j, 3.4, 0.14, 1.9, rgb(0x1e3a8a));
        b.box(x + i, 1.05, z + j, 3.4, 0.02, 0.08, rgb(0x93c5fd));
      }
    solid(x, z, 8, 7);
  });
  // яблоневый сад и стеклянные теплицы
  place(446, 120, 12, 9, (x, z) => {
    for (let i = -10; i <= 2; i += 4)
      for (let j = -7; j <= 7; j += 4.6) {
        b.box(x + i, 0, z + j, 0.4, 1.4, 0.4, rgb(0x6d4729));
        b.cone(x + i, 1.1, z + j, 1.7, 2.1, 8, rgb(0x3f8f3f), rgb(0x4ca64c));
        for (let k = 0; k < 3; k++) b.box(x + i + Math.cos(k * 2.1) * 1.1, 1.7, z + j + Math.sin(k * 2.1) * 1.1, 0.28, 0.28, 0.28, rgb(0xef4444));
      }
    for (const dz of [-4, 4]) {
      b.box(x + 8, 0, z + dz, 6, 2, 4, rgb(0xcffafe));
      for (let k = 0; k < 3; k++) b.box(x + 8, 2 + k * 0.35, z + dz, 6, 0.36, 4 * (1 - k * 0.3), rgb(0xa5f3fc));
      solid(x + 8, z + dz, 3, 2);
    }
    sign("ЯБЛОКИ", "#166534", x - 9, z + 10);
  });
  // аэродром с ангаром и кукурузником
  place(540, -2, 11, 6, (x, z) => {
    b.flat(x - 11, x + 11, z - 6, z + 6, 0.12, rgb(0x6b7280), GROUND.asphalt);
    for (let k = 0; k < 4; k++) b.box(x - 6, k * 0.9, z - 2, 8 - k * 1.6, 0.92, 6, rgb(0x94a3b8));
    b.box(x - 6, 0, z + 1.05, 4.5, 2.2, 0.1, rgb(0x1f2937));
    b.box(x + 5, 0.9, z, 5, 1.1, 1.1, rgb(0xdc2626));
    b.box(x + 5.5, 1.2, z, 1.2, 0.16, 7, rgb(0xfacc15));
    b.box(x + 5.5, 2.5, z, 1.2, 0.16, 7, rgb(0xfacc15));
    b.box(x + 2.8, 1.5, z, 0.8, 1.2, 0.14, rgb(0xfacc15));
    const prop = mesh(new THREE.BoxGeometry(0.1, 2.2, 0.18), 0x111827, x + 7.6, 1.45, z);
    anim.push((t) => (prop.rotation.x = t * 14));
    solid(x, z, 11, 5);
  });
  // воздушные шары над лугом
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const c = [0xf43f5e, 0x22d3ee, 0xfacc15, 0x8b5cf6, 0x22c55e, 0xfb923c][i];
    mesh(new THREE.SphereGeometry(2.6, 14, 12), c, 0, 0, 0, g).scale.y = 1.15;
    mesh(new THREE.ConeGeometry(1.4, 2, 12, 1, true), 0xf8fafc, 0, -3.4, 0, g).rotation.x = Math.PI;
    mesh(new THREE.BoxGeometry(1, 0.8, 1), 0x7c4a2d, 0, -5, 0, g);
    group.add(g);
    const bx = 250 + i * 68;
    const bz = i % 2 ? -24 : 165;
    anim.push((t) => g.position.set(bx + Math.sin(t * 0.07 + i) * 18, 13 + Math.sin(t * 0.4 + i * 2) * 2, bz + Math.cos(t * 0.05 + i) * 8));
  }
  // дальний план за пределами дорог: горы со снегом, холмы, ельники и дальние деревни
  for (let i = 0; i < 34; i++) {
    const x = 215 + i * 14 + rand() * 8;
    const z = -72 - rand() * 44;
    const h = 9 + rand() * 17;
    const r = 9 + rand() * 9;
    b.cone(x, -1, z, r, h, 6, rgb(pick([0x6b7a8f, 0x7b8794, 0x5f7d6a])));
    if (h > 17) b.cone(x, h * 0.64 - 1, z, r * 0.37, h * 0.37, 6, rgb(0xf8fafc));
  }
  for (let i = 0; i < 520; i++) {
    const south = i % 3 !== 0;
    const x = 204 + rand() * 450;
    const z = south ? 154 + rand() * 40 : -16 - rand() * 28;
    if (isRoad(x, z) || isWater(x, z) || (z > RIVER.z0 - 2 && z < RIVER.z1 + 2)) continue;
    pine(x, z, 0.9 + rand());
  }
  for (let i = 0; i < 9; i++) {
    const cx = 230 + i * 48 + rand() * 12;
    const cz = 176 + rand() * 20;
    b.cone(cx + 14, -1, cz + 6, 13 + rand() * 6, 4 + rand() * 5, 9, rgb(0x6aa84f));
    for (let k = 0; k < 3; k++) {
      const x = cx + k * 5;
      const z = cz - 6 + (k % 2) * 4;
      b.box(x, 0, z, 3.4, 2.4, 3, rgb(pick([0xfef3c7, 0xfecaca, 0xbfdbfe, 0xd9f99d])));
      b.cone(x, 2.4, z, 2.9, 1.8, 4, rgb(pick([0x9f3a2c, 0x334155, 0x166534])));
      b.box(x + 0.6, 0.8, z + 1.52, 0.8, 0.8, 0.05, rgb(0xfef08a), LIT);
    }
  }
  // разноцветные поля-заплатки
  for (let i = 0; i < 70; i++) {
    const x = 214 + rand() * 410;
    const z = -10 + rand() * 158;
    const w = 6 + rand() * 9;
    const d = 5 + rand() * 7;
    if (!clear(x, z, w / 2, d / 2) || taken(x, z, w / 2, d / 2)) continue;
    b.flat(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0.105 + rand() * 0.008, rgb(pick([0xd9c35a, 0x9bbf4a, 0x6f9e45, 0xb98a52, 0xc7a0d6])), GROUND.gravel);
  }

  // стога и амбары вдоль всех дорог — чтобы пустот не оставалось
  for (let i = 0; i < 150; i++) {
    const x = 212 + rand() * 410;
    const z = -12 + rand() * 164;
    const r = rand();
    const hw = r < 0.12 ? 3.5 : 1.5;
    if (!clear(x, z, hw, hw) || taken(x, z, hw, hw)) continue;
    if (r < 0.12) {
      const c = pick([0xb91c1c, 0x1d4ed8, 0x15803d, 0xfef3c7]);
      b.box(x, 0, z, 6, 3, 4.6, rgb(c));
      for (let k = 0; k < 4; k++) b.box(x, 3 + k * 0.4, z, 6.3, 0.42, 4.8 * (1 - k * 0.25), rgb(0x57534e));
      b.box(x + 3.02, 0, z, 0.08, 2, 1.8, rgb(0xfafaf9));
      solid(x, z, 3, 2.3);
    } else if (r < 0.45) {
      b.box(x, 0, z, 1.8, 1.4, 1.4, rgb(0xeab308));
      b.box(x, 0.2, z, 1.9, 0.15, 1.5, rgb(0xa16207));
      world.circle(x, z, 1);
    } else if (r < 0.62) {
      b.box(x, 0, z, 0.16, 3.4, 0.16, rgb(0x6d4729));
      b.box(x, 3, z, 1.8, 0.12, 0.12, rgb(0x6d4729));
      b.box(x + 0.6, 2.4, z, 0.5, 0.6, 0.4, rgb(0x38bdf8));
    } else {
      for (let k = 0; k < 5; k++) b.cone(x + rand() * 3 - 1.5, 0, z + rand() * 3 - 1.5, 0.4, 0.7, 5, rgb(pick([0xf43f5e, 0xfacc15, 0xf8fafc, 0xa855f7, 0x22c55e])));
    }
  }

  group.add(b.build());
  return { group, guards, animate: (t: number) => anim.forEach((f) => f(t)) };
}
