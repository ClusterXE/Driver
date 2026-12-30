// Природа (Quaternius), загородные биомы и «плотность» города: кафе, стройки, шары, птицы.
import * as THREE from "three";
import { NO_TEX, cityMaterial, cutoutDepth, model } from "./assets";
import { Builder, rgb } from "./builder";
import type { City } from "./city";
import { Crowd, person } from "./crowd";
import { signBoard, type Decor } from "./decor";
import { COUNTRY, EDGES, POND, RAIL_X, RIVER, height, isRoad, isWater, pointOn, rng, zoneOf, X, Z } from "./map";
import { project } from "./nav";

export function buildFlora(city: City, crowd: Crowd): Decor {
  const group = new THREE.Group();
  const b = new Builder();
  const world = city.world;
  const rand = rng(90210);
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  const range = (a: number, c: number) => a + rand() * (c - a);
  const anim: ((t: number, night: number, focus?: { x: number; z: number }) => void)[] = [];
  /** в изометрии высокий объект заслоняет землю «за собой» — рядом с машиной прячем */
  const covers = (o: THREE.Object3D, focus?: { x: number; z: number }) =>
    !!focus && Math.hypot(o.position.x - o.position.y * 1.08 - focus.x, o.position.z - o.position.y * 1.08 - focus.z) < 24;

  /** расстояние от точки до края любого проезда */
  const clearance = (x: number, z: number) => {
    const pr = project({ x, z });
    const kind = EDGES[pr.edge].kind;
    return pr.dist - (kind === "street" ? 8 : kind === "road" ? 5.5 : 3.4);
  };
  const free = (x: number, z: number, r: number) =>
    !isRoad(x, z) && !isWater(x, z) && clearance(x, z) > r && Math.abs(x - RAIL_X) > 6 + r &&
    !(z > RIVER.z0 - 1 - r && z < RIVER.z1 + 1 + r) && !world.overlaps(x - r, x + r, z - r, z + r);

  // ---------- природа: инстансы по клеткам, чтобы лишнее отсекалось ----------
  const cells = new Map<string, { name: string; m: THREE.Matrix4[] }>();
  const dummy = new THREE.Object3D();
  const plant = (name: string, x: number, z: number, scale = 1, lift = 0.08, rot = rand() * 6.28) => {
    const key = `${name}:${Math.floor(x / 90)}:${Math.floor(z / 90)}`;
    let c = cells.get(key);
    if (!c) cells.set(key, (c = { name, m: [] }));
    dummy.position.set(x, height(x, z) + lift, z);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    c.m.push(dummy.matrix.clone());
  };
  /** россыпь растений по прямоугольнику */
  const scatter = (x0: number, x1: number, z0: number, z1: number, n: number, names: string[], o: { r?: number; solid?: number; s?: [number, number] } = {}) => {
    const { r = 1, solid = 0, s = [0.8, 1.2] } = o;
    let placed = 0;
    for (let i = 0; i < n * 3 && placed < n; i++) {
      const x = range(x0, x1);
      const z = range(z0, z1);
      if (!free(x, z, r)) continue;
      plant(pick(names), x, z, range(s[0], s[1]));
      if (solid) world.circle(x, z, solid);
      placed++;
    }
  };

  const GROUNDLING = ["Grass", "Grass_2", "Flowers", "Plant_1", "Grass"];
  const BUSH = ["Bush_1", "Bush_2", "BushBerries_1", "Plant_3"];
  const ROCKS = ["Rock_1", "Rock_3", "Rock_5", "Rock_Moss_2", "Rock_Moss_4"];

  // ---------- город: газоны, парки, дворы ----------
  for (let i = 0; i < X.length - 1; i++)
    for (let j = 0; j < Z.length - 1; j++) {
      const zone = zoneOf(i, j);
      const [x0, x1, z0, z1] = [X[i] + 9, X[i + 1] - 9, Z[j] + 9, Z[j + 1] - 9];
      if (zone === "park") {
        scatter(x0, x1, z0, z1, 7, ["Willow_1", "CommonTree_3", "BirchTree_1", "CommonTree_Autumn_2"], { r: 1.4, solid: 0.45 });
        scatter(x0, x1, z0, z1, 26, BUSH, { r: 0.6 });
        scatter(x0, x1, z0, z1, 60, GROUNDLING, { r: 0.2, s: [0.8, 1.4] });
      } else if (zone === "forest") {
        scatter(x0, x1, z0, z1, 18, ["PineTree_1", "PineTree_2", "PineTree_3", "BirchTree_2", "CommonTree_1"], { r: 1.3, solid: 0.45 });
        scatter(x0, x1, z0, z1, 34, [...BUSH, "TreeStump_Moss", "WoodLog_Moss", "Rock_Moss_4"], { r: 0.6 });
        scatter(x0, x1, z0, z1, 50, GROUNDLING, { r: 0.2 });
      } else if (zone === "suburb") {
        scatter(x0, x1, z0, z1, 8, ["CommonTree_4", "BirchTree_1", "CommonTree_Autumn_1"], { r: 1.2, solid: 0.4, s: [0.7, 0.95] });
        scatter(x0, x1, z0, z1, 26, [...BUSH, "Flowers", "Flowers"], { r: 0.4 });
      } else {
        scatter(x0, x1, z0, z1, 12, ["Bush_1", "Bush_2", "Flowers", "Plant_1"], { r: 0.4, s: [0.6, 0.9] });
      }
    }
  // ивы и камни вдоль реки, кувшинки в пруду
  for (let x = -225; x < 185; x += 9) {
    for (const z of [RIVER.z0 - 3.4, RIVER.z1 + 3.4]) {
      const px = x + range(-3, 3);
      if (isRoad(px, z) || clearance(px, z) < 1.4 || Math.abs(px - RAIL_X) < 8 || world.overlaps(px - 1, px + 1, z - 1, z + 1)) continue;
      const r = rand();
      if (r < 0.3) {
        plant(pick(["Willow_1", "Willow_2"]), px, z, range(0.7, 0.95));
        world.circle(px, z, 0.4);
      } else plant(pick(r < 0.65 ? BUSH : ROCKS), px, z, range(0.7, 1));
    }
  }
  for (let i = 0; i < 26; i++) {
    const a = rand() * 6.28;
    const d = range(2, POND.r - 1.5);
    plant("Lilypad", POND.x + Math.cos(a) * d, POND.z + Math.sin(a) * d, range(0.7, 1.3), 0.05);
  }
  // кустики и цветы у тротуаров
  for (const e of EDGES) {
    if (e.kind !== "street") continue;
    for (let s = 9; s < e.len - 9; s += 6.5) {
      const p = pointOn(e, s);
      const side = rand() < 0.5 ? 1 : -1;
      const x = p.x - p.dz * side * 8.9;
      const z = p.z + p.dx * side * 8.9;
      if (rand() < 0.55 && !isRoad(x, z) && !isWater(x, z) && Math.abs(x - RAIL_X) > 7 && !world.overlaps(x - 0.6, x + 0.6, z - 0.6, z + 0.6))
        plant(pick(["Bush_1", "Flowers", "Plant_1", "Grass_2", "Bush_2"]), x, z, range(0.55, 0.85), 0.15);
    }
  }

  // ---------- город: летние кафе и лотки ----------
  const people = (x: number, z: number, o: Parameters<typeof person>[2]) => crowd.add(person(x, z, o));
  const UMBRELLA = [0xef4444, 0x0ea5e9, 0xf59e0b, 0x10b981, 0xa855f7];
  let cafes = 0;
  let stalls = 0;
  for (let i = 0; i < 2400 && (cafes < 34 || stalls < 22); i++) {
    const e = pick(EDGES.filter((q) => q.kind === "street" && q.len > 26));
    const p = pointOn(e, range(9, e.len - 9));
    const side = rand() < 0.5 ? 1 : -1;
    const x = p.x - p.dz * side * 9.4;
    const z = p.z + p.dx * side * 9.4;
    if (isRoad(x, z) || isWater(x, z) || Math.abs(x - RAIL_X) < 9 || (z > RIVER.z0 - 5 && z < RIVER.z1 + 5) || world.overlaps(x - 1.3, x + 1.3, z - 1.3, z + 1.3)) continue;
    const y = height(x, z) + 0.14;
    const c = pick(UMBRELLA);
    if (cafes <= stalls * 1.5 && cafes < 34) {
      b.box(x, y, z, 0.12, 2.3, 0.12, rgb(0xd1d5db));
      b.cone(x, y + 2.1, z, 1.35, 0.55, 8, rgb(c), rgb(0xf8fafc));
      b.box(x, y + 0.7, z, 1, 0.08, 1, rgb(0xf8fafc));
      for (const [dx, dz, h] of [[0.85, 0, -1.57], [-0.85, 0, 1.57]]) {
        b.box(x + dx, y, z + dz, 0.45, 0.45, 0.45, rgb(0x78350f));
        if (rand() < 0.7) people(x + dx, z + dz, { pose: "sit", h });
      }
      cafes++;
    } else {
      const along = Math.abs(p.dx) > 0.5 ? 0 : Math.PI / 2;
      b.box(x, y, z, 2, 0.9, 0.9, rgb(0x92400e), NO_TEX, along);
      for (let k = -0.7; k <= 0.7; k += 0.35) b.box(x + (along ? 0 : k), y + 0.9, z + (along ? k : 0), 0.3, 0.25, 0.5, rgb(pick([0xef4444, 0xf97316, 0x84cc16, 0xfacc15])), NO_TEX, along);
      for (let k = -1; k <= 1; k += 0.4) b.box(x + (along ? 0 : k), y + 2.1, z + (along ? k : 0), 0.4, 0.12, 1.3, rgb(Math.round(k * 5) % 4 ? c : 0xf8fafc), NO_TEX, along);
      people(x - p.dz * side * 0.9, z + p.dx * side * 0.9, { pose: "work", h: Math.atan2(p.dz * side, -p.dx * side) });
      stalls++;
    }
    world.circle(x, z, 1);
  }
  // прохожие, гуляющие по тротуарам
  for (const e of EDGES.filter((q) => q.kind === "street" && q.len > 30)) {
    if (rand() > 0.75) continue;
    const side = rand() < 0.5 ? 6.7 : -6.7;
    const a = pointOn(e, 9);
    const c = pointOn(e, e.len - 9);
    const path = [
      { x: a.x - a.dz * side, z: a.z + a.dx * side },
      { x: c.x - c.dz * side, z: c.z + c.dx * side },
    ];
    const k = rand();
    people(path[0].x + (path[1].x - path[0].x) * k, path[0].z + (path[1].z - path[0].z) * k, { pose: "walk", path, seg: 1, speed: range(1, 2.2) });
  }

  // ---------- стройки с кранами ----------
  const cranes: THREE.Group[] = [];
  let sites = 0;
  for (let i = 0; i < 900 && sites < 5; i++) {
    const x = range(-225, 180);
    const z = range(-170, 170);
    if (!free(x, z, 3.2)) continue;
    const y = height(x, z) + 0.1;
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) b.box(x + dx, y, z + dz, 0.25, 4.6, 0.25, rgb(0x9ca3af));
    for (const h of [2.2, 4.4]) b.box(x, y + h, z, 4.8, 0.2, 4.8, rgb(0xa8a29e));
    b.box(x + 2.6, y, z + 2.6, 0.5, 13, 0.5, rgb(0xf59e0b));
    const jib = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xfbbf24 });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 0.4), mat);
    arm.position.x = 4;
    const rope = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4, 0.08), new THREE.MeshLambertMaterial({ color: 0x1f2937 }));
    rope.position.set(9, -2, 0);
    const load = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 1.2), new THREE.MeshLambertMaterial({ color: 0xb45309 }));
    load.position.set(9, -4.2, 0);
    jib.add(arm, rope, load);
    jib.position.set(x + 2.6, y + 13, z + 2.6);
    group.add(jib);
    cranes.push(jib);
    people(x - 2.8, z, { pose: "work", color: 0xf59e0b });
    people(x, z + 3, { pose: "work", color: 0xf59e0b });
    world.box(x - 2.4, x + 2.9, z - 2.4, z + 2.9);
    sites++;
  }
  anim.push((t) => cranes.forEach((c, i) => (c.rotation.y = Math.sin(t * 0.12 + i * 2) * 2.2 + i)));

  // ---------- воздушные шары, дирижабль, стаи птиц ----------
  const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const balloons = [0xef4444, 0xfacc15, 0x3b82f6, 0xa855f7, 0x22c55e, 0xf97316].map((c, i) => {
    const g = new THREE.Group();
    g.scale.setScalar(0.7);
    const top = new THREE.Mesh(new THREE.SphereGeometry(3.2, 14, 10), lam(c));
    top.scale.y = 1.2;
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.3, 6, 18).rotateX(Math.PI / 2), lam(0xf8fafc));
    const basket = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1, 1.3), lam(0x78350f));
    basket.position.y = -5.4;
    g.add(top, stripe, basket);
    group.add(g);
    return { g, x: i < 3 ? range(-200, 170) : range(260, 620), z: range(-150, 150), p: i * 1.7 };
  });
  const blimp = new THREE.Group();
  {
    const hull = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 10), lam(0xe2e8f0));
    hull.scale.set(3, 1, 1);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(2, 5, 0.3), lam(0xf59e0b));
    fin.position.x = -8;
    const sign = signBoard("DRIVER", "#1d4ed8", "садись и лети", 8);
    sign.position.set(0, -3.6, 3.1);
    sign.children.slice(2).forEach((c) => (c.visible = false));
    blimp.add(hull, fin, sign);
    group.add(blimp);
  }
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.25, -0.8, 0.1, -0.2, 0, 0, -0.1, 0, 0, 0.25, 0, 0, -0.1, 0.8, 0.1, -0.2], 3));
  birdGeo.computeVertexNormals();
  const birds = new THREE.InstancedMesh(birdGeo, new THREE.MeshBasicMaterial({ color: 0x334155, side: THREE.DoubleSide }), 72);
  birds.frustumCulled = false;
  group.add(birds);
  anim.push((t, night, focus) => {
    for (const q of balloons) {
      q.g.position.set(q.x + Math.sin(t * 0.04 + q.p) * 30, 26 + Math.sin(t * 0.3 + q.p) * 2, q.z + Math.cos(t * 0.03 + q.p) * 24);
      q.g.visible = night < 0.7 && !covers(q.g, focus);
    }
    const a = t * 0.035;
    blimp.position.set(-20 + Math.cos(a) * 160, 34, 0 + Math.sin(a) * 110);
    blimp.rotation.y = -a - Math.PI / 2;
    blimp.visible = !covers(blimp, focus);
    birds.visible = night < 0.6;
    for (let i = 0; i < 72; i++) {
      const f = Math.floor(i / 12);
      const cx = [-32, 0, -150, 130, 340, 560][f] + Math.sin(t * 0.11 + f) * 40;
      const cz = [28, 118, -90, -130, 60, 90][f] + Math.cos(t * 0.09 + f * 2) * 30;
      const k = i % 12;
      dummy.position.set(cx + Math.sin(t * 0.8 + k) * 3 + (k % 4) * 1.6, 13 + Math.sin(t * 2 + k * 1.3) + (k % 3), cz + Math.cos(t * 0.7 + k * 2) * 3 + Math.floor(k / 4) * 1.6);
      dummy.rotation.set(0, Math.atan2(Math.cos(t * 0.11 + f) * 4.4, -Math.sin(t * 0.09 + f * 2) * 2.7), 0);
      dummy.scale.set(1, 1 + Math.sin(t * 11 + k) * 3, 1);
      dummy.updateMatrix();
      birds.setMatrixAt(i, dummy.matrix);
    }
    birds.instanceMatrix.needsUpdate = true;
  });

  // ========== ЗАГОРОД: биомы ==========
  // берёзовая роща и цветочные луга у выезда из города
  scatter(206, 300, -20, -8, 40, ["BirchTree_1", "BirchTree_2", "BirchTree_Autumn_1"], { r: 2 });
  scatter(206, 300, 9, 42, 36, ["BirchTree_1", "BirchTree_2"], { r: 2, solid: 0.4 });
  scatter(200, 330, -20, 44, 260, ["Flowers", "Flowers", "Grass_2", "Plant_1", "Bush_1"], { r: 0.3, s: [0.9, 1.5] });
  // кукурузное и пшеничное поля фермы
  for (let x = 372; x < 414; x += 1.9)
    for (let z = 30; z < 62; z += 1.5) if (free(x, z, 0.6)) plant("Corn_1", x + range(-0.2, 0.2), z, range(0.8, 1.1));
  for (let x = 268; x < 322; x += 1.6)
    for (let z = 12; z < 40; z += 1.6) if (free(x, z, 0.8)) plant("Wheat", x + range(-0.4, 0.4), z + range(-0.4, 0.4), range(0.9, 1.3));
  // чучело
  for (const [x, z] of [[292, 26], [393, 46]]) {
    b.box(x, 0, z, 0.15, 2.2, 0.15, rgb(0x78350f));
    b.box(x, 1.4, z, 1.5, 0.12, 0.12, rgb(0x78350f));
    b.box(x, 1.1, z, 0.6, 0.7, 0.3, rgb(0xdc2626));
    b.box(x, 2.1, z, 0.45, 0.45, 0.45, rgb(0xfde68a));
    b.cone(x, 2.5, z, 0.55, 0.45, 8, rgb(0x92400e));
  }
  // осенний лес вдоль тракта
  scatter(322, 430, 84, 150, 120, ["CommonTree_Autumn_1", "CommonTree_Autumn_2", "BirchTree_Autumn_1", "CommonTree_3"], { r: 2 });
  scatter(322, 430, 84, 150, 140, [...BUSH, "TreeStump_Moss", "WoodLog_Moss", "Grass"], { r: 0.6 });
  // сад и клумбы в Берёзовке
  scatter(430, 540, 44, 62, 26, ["CommonTree_4", "CommonTree_3"], { r: 1.6, solid: 0.4, s: [0.6, 0.8] });
  scatter(428, 545, 62, 112, 150, ["Flowers", "Bush_2", "BushBerries_1", "Grass_2"], { r: 0.4 });
  // пальмовый курорт и ивы у озера
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * 6.28;
    const d = range(25, 32);
    const x = 566 + Math.cos(a) * d;
    const z = 62 + Math.sin(a) * d * 0.8;
    if (!free(x, z, 1.4)) continue;
    const name = Math.cos(a) > 0 ? pick(["PalmTree_1", "PalmTree_2"]) : pick(["Willow_1", "Willow_2"]);
    plant(name, x, z, range(0.85, 1.15));
    world.circle(x, z, 0.4);
  }
  for (let i = 0; i < 40; i++) {
    const a = rand() * 6.28;
    const d = range(8, 20);
    plant("Lilypad", 566 + Math.cos(a) * d, 62 + Math.sin(a) * d * 0.75, range(1, 1.8), 0.1);
  }
  scatter(470, 632, 15, 24, 24, ["PalmTree_1", "PalmTree_2", "Bush_1"], { r: 0.8 });
  // пустынный каньон за объездной
  const sand = (x0: number, x1: number, z0: number, z1: number) => b.flat(x0, x1, z0, z1, 0.115, rgb(0xd9a866));
  sand(627, 700, -14, 70);
  sand(634, 710, 70, 150);
  for (let i = 0; i < 46; i++) {
    const x = range(630, 696);
    const z = range(-10, 148);
    if (isRoad(x, z) || clearance(x, z) < 4) continue;
    const w = range(2.5, 7);
    const h = range(2, x > 655 ? 13 : 4);
    const c = pick([0xc2703d, 0xb45f31, 0xd98a52]);
    b.box(x, 0, z, w, h, w * range(0.7, 1.2), rgb(c), NO_TEX, rand());
    b.box(x, h, z, w * 0.7, h * 0.25, w * 0.6, rgb(0xe0a064), NO_TEX, rand());
  }
  scatter(626, 660, -12, 148, 70, ["Cactus_1", "Cactus_2", "CactusFlower_1"], { r: 0.8, s: [0.9, 1.6] });
  scatter(626, 690, -12, 148, 60, ["Rock_1", "Rock_3", "Rock_5"], { r: 0.8, s: [0.8, 2] });
  // снежные горы на севере
  for (let i = 0; i < 26; i++) {
    const x = range(236, 690);
    const z = range(188, 226);
    const h = range(12, 26);
    b.cone(x, -0.5, z, h * 0.75, h, 6, rgb(0x8b95a3), rgb(0x79828f));
    b.cone(x, h * 0.62 - 0.5, z, h * 0.29, h * 0.385, 6, rgb(0xf8fafc));
  }
  scatter(240, 690, 162, 186, 110, ["PineTree_Snow_1", "PineTree_1", "PineTree_2", "CommonTree_Snow_1"], { r: 1.4 });
  scatter(240, 690, 154, 190, 70, ROCKS, { r: 1, s: [1, 2.6] });
  // сосновый бор на юге за рекой
  scatter(240, 690, -108, -52, 150, ["PineTree_1", "PineTree_2", "PineTree_3", "PineTree_3", "BirchTree_2"], { r: 1.4 });
  scatter(240, 690, -108, -50, 100, [...BUSH, "Rock_Moss_2", "TreeStump_Moss"], { r: 0.8 });
  // туристический лагерь
  {
    const [cx, cz] = [356, 126];
    for (const [dx, dz, c] of [[-5, 0, 0xf97316], [5, 2, 0x22c55e], [0, -6, 0x3b82f6]]) {
      b.cone(cx + dx, 0, cz + dz, 2, 2.4, 4, rgb(c));
      world.circle(cx + dx, cz + dz, 1.4);
    }
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 6), new THREE.MeshBasicMaterial({ color: 0xff8a1c }));
    fire.position.set(cx, 0.8, cz);
    group.add(fire);
    anim.push((t) => fire.scale.set(1 + Math.sin(t * 17) * 0.15, 1 + Math.sin(t * 11) * 0.3, 1));
    for (let i = 0; i < 4; i++) people(cx + Math.cos(i * 1.57 + 0.7) * 2.2, cz + Math.sin(i * 1.57 + 0.7) * 2.2, { pose: i ? "sit" : "dance", h: -i * 1.57 - 2.3 });
  }
  // древний круг камней
  {
    const [cx, cz] = [470, 134];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.28;
      b.box(cx + Math.cos(a) * 8, 0, cz + Math.sin(a) * 8, 1.6, 4.4, 1, rgb(0x9ca3af), NO_TEX, -a + 1.57);
      if (i % 2) b.box(cx + Math.cos(a + 0.31) * 8, 4.4, cz + Math.sin(a + 0.31) * 8, 5.6, 0.8, 1.1, rgb(0x8b929c), NO_TEX, -a - 0.31 + 1.57);
    }
    scatter(cx - 14, cx + 14, cz - 12, cz + 12, 40, ["Grass", "Grass_2", "Flowers", "Rock_1"], { r: 0.5 });
  }
  // старое кладбище с сухими деревьями
  {
    const [cx, cz] = [548, 138];
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        const x = cx - 9 + i * 5 + range(-0.5, 0.5);
        const z = cz - 5 + j * 4.5;
        if (!free(x, z, 0.4)) continue;
        b.box(x, 0, z, 1, range(0.8, 1.5), 0.3, rgb(0x78818c), NO_TEX, range(-0.15, 0.15));
      }
    scatter(cx - 16, cx + 16, cz - 9, cz + 9, 10, ["CommonTree_Dead_2", "BirchTree_Dead_1", "Willow_Dead_1"], { r: 1 });
  }
  // ветряки на холме и солнечная ферма
  const rotors: THREE.Group[] = [];
  for (const [x, z] of [[600, 168], [648, 176], [262, 170]]) {
    b.cone(x, 0, z, 0.9, 16, 8, rgb(0xf1f5f9));
    const rotor = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.1), lam(0xf8fafc));
      blade.position.y = 3.5;
      const pivot = new THREE.Group();
      pivot.rotation.z = (i * Math.PI * 2) / 3;
      pivot.add(blade);
      rotor.add(pivot);
    }
    rotor.position.set(x, 15, z + 1);
    group.add(rotor);
    rotors.push(rotor);
  }
  anim.push((t) => rotors.forEach((r, i) => (r.rotation.z = t * 1.2 + i)));
  for (let x = 442; x < 500; x += 5)
    for (let z = -12; z < -2; z += 4)
      if (free(x, z, 1.6)) b.box(x, 0.8, z, 3.6, 0.15, 2.2, rgb(0x1e3a8a));
  for (const [text, color, sub, x, z] of [
    ["КАНЬОН", "#9a3412", "кактусы не кормить", 622, 40],
    ["КЕМПИНГ", "#166534", "костёр и гитара", 366, 100],
    ["КАМНИ", "#334155", "им 4000 лет", 470, 120],
    ["ПЕРЕВАЛ", "#1e3a8a", "осторожно, лоси", 252, 16],
  ] as const) {
    if (!free(x, z, 1)) continue;
    const s = signBoard(text, color, sub);
    s.position.set(x, height(x, z), z);
    s.rotation.y = -Math.PI / 4;
    group.add(s);
    world.circle(x, z, 0.5);
  }
  // редкая растительность по всему загороду
  scatter(COUNTRY.x0 + 6, COUNTRY.x1, COUNTRY.z0, COUNTRY.z1, 420, [...GROUNDLING, "Bush_1", "Rock_1"], { r: 0.4 });

  // ---------- сборка ----------
  const solid = cityMaterial({ xray: true, cutout: true });
  const flat = cityMaterial({ cutout: true });
  const depth = cutoutDepth();
  for (const { name, m } of cells.values()) {
    const geo = model("nat_" + name).solid!;
    const tall = model("nat_" + name).box.max.y > 2.5;
    const mesh = new THREE.InstancedMesh(geo, tall ? solid : flat, m.length);
    m.forEach((mm, i) => mesh.setMatrixAt(i, mm));
    mesh.castShadow = tall;
    if (tall) mesh.customDepthMaterial = depth;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  group.add(b.build());
  return {
    group,
    animate: (t, night, focus) => {
      for (const f of anim) f(t, night, focus);
    },
  };
}
