// Большой загород: холмы, деревни, просёлки, поля, река с деревянными мостами и озёра.
import * as THREE from "three";
import { GROUND, NO_TEX } from "./assets";
import { Builder, rgb, type RGB } from "./builder";
import type { City } from "./city";
import { signBoard } from "./decor";
import { COUNTRY, EDGES, RIVER, WILD_BRIDGES, height, isRoad, pointOn, rng } from "./map";
import { project } from "./nav";
import { lam, part } from "./vehicles";

const LIT = NO_TEX + 64;
const WOOD_WALLS = [0x8b5a2b, 0xa9713d, 0x7c5236, 0xc9a26b, 0xd8d0c0, 0x8fa3ad];
const ROOF_TONES = [0x7f2d22, 0x35414f, 0x4d6b3a, 0x6b4a32, 0x9a4b36];
const LAKES = [
  { x: 470, z: -96, rx: 20, rz: 13 },
  { x: 330, z: 214, rx: 24, rz: 16 },
];

export function buildWilds(city: City) {
  const group = new THREE.Group();
  const b = new Builder();
  const world = city.world;
  const rand = rng(808017);
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  const range = (a: number, c: number) => a + rand() * (c - a);
  const anim: ((t: number) => void)[] = [];
  const reserved: [number, number, number][] = LAKES.map((l) => [l.x, l.z, Math.max(l.rx, l.rz) + 2]);

  const inLake = (x: number, z: number, pad = 0) => LAKES.some((l) => ((x - l.x) / (l.rx + pad)) ** 2 + ((z - l.z) / (l.rz + pad)) ** 2 < 1);
  const roadDist = (x: number, z: number) => {
    const pr = project({ x, z });
    return EDGES[pr.edge].kind === "road" ? pr.dist : pr.dist + 20;
  };
  const inOldCountry = (x: number, z: number) => x < 640 && z > -22 && z < 156;
  /** свободна ли круглая площадка под постройку */
  const free = (x: number, z: number, r: number) =>
    x - r > 210 && x + r < COUNTRY.x1 - 2 && z - r > COUNTRY.z0 + 2 && z + r < COUNTRY.z1 - 2 &&
    !(z + r > RIVER.z0 - 3 && z - r < RIVER.z1 + 3) && !isRoad(x, z) && roadDist(x, z) > 5.5 + r &&
    !reserved.some(([a, c, q]) => Math.hypot(x - a, z - c) < r + q) && !world.overlaps(x - r, x + r, z - r, z + r);
  const take = (x: number, z: number, r: number, solid = r) => {
    reserved.push([x, z, r]);
    if (solid > 0) world.box(x - solid, x + solid, z - solid, z + solid);
  };

  // ---------- земля с рельефом ----------
  const STEP = 8;
  for (let x = 248; x < COUNTRY.x1 + 80; x += STEP)
    for (let z = -270; z < COUNTRY.z1 + 80; z += STEP) {
      const x1 = x + STEP;
      const z1 = z + STEP;
      // клетки у реки подрезаются по берегам
      const spans: [number, number][] = z1 <= RIVER.z0 || z >= RIVER.z1 ? [[z, z1]] : [];
      if (z < RIVER.z0 && z1 > RIVER.z0) spans.push([z, RIVER.z0]);
      if (z < RIVER.z1 && z1 > RIVER.z1) spans.push([RIVER.z1, z1]);
      const patch = Math.sin(x * 0.047) * Math.cos(z * 0.039);
      const tone: RGB = patch > 0.35 ? [1.3, 1.38, 0.9] : patch < -0.35 ? [0.92, 1.14, 0.82] : [1.14, 1.3, 0.94];
      for (const [a, c] of spans)
        b.quad([x, height(x, a) + 0.08, a], [x, height(x, c) + 0.08, c], [x1, height(x1, c) + 0.08, c], [x1, height(x1, a) + 0.08, a], tone, GROUND.grass);
    }
  b.flat(248, COUNTRY.x1 + 80, RIVER.z0, RIVER.z1, -0.6, rgb(0x2f7fb5));

  // ---------- река: берега и деревянные мосты ----------
  let from = 206;
  for (const bx of WILD_BRIDGES) {
    world.box(from, bx - 6, RIVER.z0, RIVER.z1);
    from = bx + 6;
    for (let z = RIVER.z0 - 1; z < RIVER.z1 + 1; z += 1.4) b.box(bx, -0.15, z + 0.7, 12, 0.3, 1.3, rgb(rand() < 0.5 ? 0xa9713d : 0x8b5a2b), GROUND.wood);
    for (const s of [-5.8, 5.8]) {
      b.box(bx + s, 1.1, (RIVER.z0 + RIVER.z1) / 2, 0.22, 0.2, RIVER.z1 - RIVER.z0 + 2, rgb(0x5b3a22), GROUND.wood);
      for (let z = RIVER.z0; z <= RIVER.z1; z += 4) b.box(bx + s, -1.2, z, 0.35, 2.4, 0.35, rgb(0x5b3a22), GROUND.wood);
    }
  }
  world.box(from, COUNTRY.x1, RIVER.z0, RIVER.z1);
  // западная граница южной части
  world.box(198, 207, 186, COUNTRY.z1);

  // ---------- озёра с пирсами ----------
  for (const l of LAKES) {
    const disc = (rx: number, rz: number, y: number, c: number) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), lam(c));
      m.scale.set(rx, 1, rz);
      m.position.set(l.x, height(l.x, l.z) + y, l.z);
      m.receiveShadow = true;
      group.add(m);
    };
    disc(l.rx + 2.5, l.rz + 2.5, 0.12, 0xd9c28f);
    disc(l.rx, l.rz, 0.16, 0x2f86b5);
    for (let k = 0; k < 9; k++) b.box(l.x - 3, 0.25, l.z + l.rz - k, 2.4, 0.2, 0.9, rgb(0x9a6b4a), GROUND.wood);
    for (let i = 0; i < 40; i++) {
      const a = rand() * 6.28;
      b.box(l.x + Math.cos(a) * (l.rx + 0.5), 0.1, l.z + Math.sin(a) * (l.rz + 0.5), 0.12, range(0.6, 1.5), 0.12, rgb(0x4d7c2a));
    }
    world.box(l.x - l.rx * 0.75, l.x + l.rx * 0.75, l.z - l.rz * 0.75, l.z + l.rz * 0.75);
  }

  // ---------- просёлки: грунт с двумя колеями ----------
  for (const e of EDGES) {
    if (!e.dirt && !(e.kind === "road" && (e.pts[0].z < -14 || e.pts[e.pts.length - 1].z > 160 || e.pts[0].z > 160))) continue;
    for (let s = 0; s < e.len; s += 3) {
      const p = pointOn(e, s);
      const q = pointOn(e, Math.min(e.len, s + 3.4));
      const strip = (o0: number, o1: number, lift: number, col: RGB, layer: number) =>
        b.quad(
          [p.x - p.dz * o0, height(p.x, p.z) + lift, p.z + p.dx * o0], [p.x - p.dz * o1, height(p.x, p.z) + lift, p.z + p.dx * o1],
          [q.x - q.dz * o1, height(q.x, q.z) + lift, q.z + q.dx * o1], [q.x - q.dz * o0, height(q.x, q.z) + lift, q.z + q.dx * o0], col, layer,
        );
      const lift = 0.19 + (e.id % 4) * 0.005;
      if (e.dirt) {
        strip(-4.4, 4.4, lift, rgb(0xb08a60).map((v) => v * 1.9) as RGB, GROUND.gravel);
        for (const o of [-2.2, 1.4]) strip(o, o + 0.8, lift + 0.02, rgb(0x8a6844), NO_TEX);
        if (rand() < 0.3) b.box(p.x - p.dz * 4.8, height(p.x, p.z), p.z + p.dx * 4.8, 0.7, 0.3, 0.7, rgb(0x8c877d), GROUND.stone, rand() * 3);
      } else {
        strip(-5, 5, lift, [0.95, 0.97, 1.02], GROUND.asphalt);
        strip(-4.7, -4.45, lift + 0.02, rgb(0xe9e7df), NO_TEX);
        strip(4.45, 4.7, lift + 0.02, rgb(0xe9e7df), NO_TEX);
      }
    }
  }

  // ---------- постройки ----------
  const house = (x: number, z: number, y: number) => {
    const w = range(4.2, 6);
    const d = range(3.6, 4.8);
    const wall = rgb(pick(WOOD_WALLS));
    const roof = rgb(pick(ROOF_TONES));
    b.box(x, y, z, w, 2.6, d, wall, GROUND.wood);
    for (let k = 0; k < 5; k++) b.box(x, y + 2.6 + k * 0.34, z, w + 0.6, 0.36, (d + 0.8) * (1 - k * 0.2), roof);
    for (const s of [-w / 4, w / 4]) {
      b.box(x + s, y + 0.9, z + d / 2 + 0.04, 0.9, 0.9, 0.08, rgb(0xffe3a1), LIT);
      b.box(x + s, y + 0.8, z + d / 2 + 0.06, 1.15, 0.1, 0.1, rgb(0xf8fafc));
    }
    b.box(x + w / 2 + 0.04, y, z, 0.08, 1.8, 0.95, rgb(0x4a2c1a));
    b.box(x + w / 4, y + 3.4, z - d / 4, 0.6, 1.4, 0.6, rgb(0x9a4b36), GROUND.stone);
    if (rand() < 0.45) {
      const smoke = [0, 1, 2].map(() => part(group, lam(0xd6dae0), 0, 0, 0, 0.5, 0.5, 0.5));
      smoke.forEach((m, i) =>
        anim.push((t) => {
          const u = (t * 0.22 + i / 3) % 1;
          m.position.set(x + w / 4 + u * 1.6, y + 5 + u * 3, z - d / 4);
          m.scale.setScalar(0.35 + u * 0.8);
          m.visible = u < 0.92;
        }),
      );
    }
  };
  const fenceLine = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.8);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const z = z0 + ((z1 - z0) * i) / n;
      if (!isRoad(x, z)) b.box(x, height(x, z), z, 0.18, 0.95, 0.18, rgb(0x9a7248), GROUND.wood);
    }
  };

  const village = (name: string, cx: number, cz: number, count: number) => {
    let built = 0;
    for (let tries = 0; tries < 500 && built < count; tries++) {
      const x = cx + range(-34, 34);
      const z = cz + range(-30, 30);
      if (!free(x, z, 4.2)) continue;
      const y = height(x, z);
      const kind = built % 7;
      if (kind === 3) {
        // огород с пугалом
        b.flat(x - 3.6, x + 3.6, z - 3.2, z + 3.2, y + 0.14, rgb(0x6b4a32));
        for (let i = -3; i <= 3; i += 1) for (let j = -2.6; j <= 2.6; j += 1.3) b.cone(x + i, y + 0.14, z + j, 0.35, range(0.35, 0.7), 5, rgb(pick([0x3f7d20, 0x65a30d, 0xf97316])));
        b.box(x, y, z, 0.16, 2.4, 0.16, rgb(0x6d4729));
        b.box(x, y + 1.5, z, 1.6, 0.14, 0.14, rgb(0x6d4729));
        b.box(x, y + 1.1, z, 0.7, 0.8, 0.3, rgb(0x2563eb));
        b.cone(x, y + 2.3, z, 0.6, 0.45, 8, rgb(0xd9a11e));
        take(x, z, 4.2, 0);
      } else if (kind === 5) {
        // колодец и стог
        for (const s of [-0.7, 0.7]) b.box(x + s, y, z, 0.2, 2.2, 0.2, rgb(0x6d4729));
        b.box(x, y, z, 1.5, 0.8, 1.5, rgb(0x8b929c), GROUND.stone);
        b.cone(x, y + 2.1, z, 1.3, 0.8, 4, rgb(0x7f2d22));
        b.cone(x + 3, y, z + 1, 1.6, 2.2, 8, rgb(0xd9a11e));
        take(x, z, 4.2, 1);
      } else {
        house(x, z, y);
        fenceLine(x - 4.2, z + 4, x + 4.2, z + 4);
        fenceLine(x - 4.2, z - 3, x - 4.2, z + 4);
        for (let k = 0; k < 4; k++) b.cone(x + range(-3.6, 3.6), y, z + range(2.8, 3.6), 0.3, 0.6, 5, rgb(pick([0xf43f5e, 0xfacc15, 0xa855f7, 0xf8fafc])));
        take(x, z, 4.6, 2.6);
      }
      built++;
    }
    // жители: куры
    const hens = Array.from({ length: 9 }, (_, i) => {
      const g = new THREE.Group();
      part(g, lam(i % 3 ? 0xf8fafc : 0xb45309), 0, 0.3, 0, 0.34, 0.34, 0.5);
      part(g, lam(0xf8fafc), 0, 0.6, 0.24, 0.2, 0.22, 0.2);
      part(g, lam(0xdc2626), 0, 0.77, 0.24, 0.06, 0.1, 0.16);
      group.add(g);
      let x = cx;
      let z = cz;
      for (let k = 0; k < 30; k++) {
        x = cx + range(-24, 24);
        z = cz + range(-22, 22);
        if (!isRoad(x, z) && !inLake(x, z, 2)) break;
      }
      return { g, x, z, p: rand() * 9 };
    });
    anim.push((t) =>
      hens.forEach((h) => {
        const x = h.x + Math.sin(t * 0.5 + h.p) * 1.2;
        const z = h.z + Math.cos(t * 0.37 + h.p * 2) * 1.2;
        h.g.position.set(x, height(x, z) + 0.1 + Math.max(0, Math.sin(t * 8 + h.p)) * 0.08, z);
        h.g.rotation.y = t * 0.5 + h.p;
      }),
    );
    // указатель у ближайшей дороги
    const pr = project({ x: cx, z: cz });
    const p = pointOn(EDGES[pr.edge], pr.s);
    const s = signBoard(name, "#2b2f36", "деревня", 5);
    // сторона обочины, где указатель не попадает на соседнюю дорогу
    const side = [7, -7, 9, -9, 11, -11].find((o) => roadDist(p.x - p.dz * o, p.z + p.dx * o) > 6.2) ?? 12;
    const sx = p.x - p.dz * side;
    const sz = p.z + p.dx * side;
    s.position.set(sx, height(sx, sz), sz);
    s.rotation.y = Math.PI / 4;
    group.add(s);
    world.circle(sx, sz, 0.4);
  };

  village("СОСНОВКА", 326, -108, 15);
  village("ОЗЁРКИ", 436, -128, 13);
  village("ДАЛЬНИЙ ХУТОР", 572, -116, 9);
  village("ЗАРЕЧЬЕ", 522, 232, 16);
  village("МЕДОВОЕ", 404, 258, 13);
  village("ЛЕСНОЙ КОРДОН", 262, 224, 8);

  // белокаменная церковь на холме и ветряная мельница
  const landmark = (x: number, z: number, r: number, make: (x: number, z: number, y: number) => void) => {
    for (let k = 0; k < 60; k++) {
      const px = x + (k ? range(-22, 22) : 0);
      const pz = z + (k ? range(-22, 22) : 0);
      if (!free(px, pz, r)) continue;
      make(px, pz, height(px, pz));
      take(px, pz, r, r * 0.6);
      return;
    }
  };
  landmark(390, -100, 6, (x, z, y) => {
    b.box(x, y, z, 7, 5, 5, rgb(0xf1ede2), GROUND.stone);
    b.box(x - 4.4, y, z, 2.8, 8.5, 2.8, rgb(0xf1ede2), GROUND.stone);
    b.cone(x - 4.4, y + 8.5, z, 2.2, 3, 8, rgb(0x35414f));
    b.box(x, y + 5, z, 3, 1.4, 3, rgb(0xf1ede2));
    b.cone(x, y + 6.4, z, 2.4, 2.6, 10, rgb(0xd9a11e));
    b.box(x - 4.4, y + 11.4, z, 0.12, 1, 0.12, rgb(0xfacc15));
    b.box(x - 4.4, y + 11.9, z, 0.6, 0.12, 0.12, rgb(0xfacc15));
  });
  for (const [mx, mz] of [[520, -150], [262, 272], [600, 190]]) {
    landmark(mx, mz, 4.5, (x, z, y) => {
      for (let k = 0; k < 4; k++) b.box(x, y + k * 1.7, z, 4.6 - k * 0.6, 1.75, 4.6 - k * 0.6, rgb(0x9a7248), GROUND.wood);
      b.cone(x, y + 6.8, z, 2.6, 1.8, 4, rgb(0x5b3a22));
      const rotor = new THREE.Group();
      rotor.position.set(x, y + 6, z + 2);
      for (let k = 0; k < 4; k++) {
        const arm = new THREE.Group();
        arm.rotation.z = (k * Math.PI) / 2;
        part(arm, lam(0x6d4729), 0, 2.6, 0, 0.18, 5.2, 0.14);
        part(arm, lam(0xe8e1cf), 0.55, 3.1, 0, 0.9, 3.6, 0.06);
        rotor.add(arm);
      }
      group.add(rotor);
      anim.push((t) => (rotor.rotation.z = t * 0.7 + mx));
    });
  }
  // поля: пшеница, рапс, пашня, капуста
  const crops = [
    { soil: 0xc9a227, tall: 0xe4bd3f, h: 0.9 },
    { soil: 0x8a9a2a, tall: 0xf5e03a, h: 0.7 },
    { soil: 0x6b4a32, tall: 0x7c5a3a, h: 0.18 },
    { soil: 0x7a5c40, tall: 0x5fa046, h: 0.45 },
  ];
  let fields = 0;
  for (let tries = 0; tries < 900 && fields < 30; tries++) {
    const x = range(226, 620);
    const z = tries % 2 ? range(-182, -58) : range(166, 310);
    if (!free(x, z, 10)) continue;
    const c = crops[fields % crops.length];
    for (let j = -8; j <= 8; j += 1.6)
      for (let i = -8; i <= 8; i += 2) {
        const y = height(x + i, z + j);
        b.box(x + i, y, z + j, 1.95, 0.14, 1.55, rgb(c.soil));
        b.box(x + i, y + 0.1, z + j, 1.7, c.h * range(0.8, 1.2), 0.5, rgb(c.tall));
      }
    if (fields % 3 === 0) for (let k = 0; k < 3; k++) b.box(x + range(-7, 7), height(x, z) + 0.3, z + range(-7, 7), 2, 1.5, 1.5, rgb(0xe0b84a));
    take(x, z, 11, 0);
    fields++;
  }
  // фруктовые сады
  for (const [ox, oz] of [[286, -160], [610, -60], [480, 190], [330, 290]]) {
    for (let i = -10; i <= 10; i += 5)
      for (let j = -7.5; j <= 7.5; j += 5) {
        const x = ox + i;
        const z = oz + j;
        if (!free(x, z, 1.6)) continue;
        const y = height(x, z);
        b.box(x, y, z, 0.4, 1.4, 0.4, rgb(0x6d4729));
        b.box(x, y + 1.2, z, 2.4, 1.7, 2.4, rgb(0x3f8f3a));
        for (let k = 0; k < 5; k++) b.box(x + range(-1.2, 1.2), y + range(1.5, 2.8), z + 1.22, 0.24, 0.24, 0.1, rgb(k % 2 ? 0xdc2626 : 0xfacc15));
        take(x, z, 1.6, 0.4);
      }
  }
  // леса на холмах
  for (let i = 0; i < 2600; i++) {
    const x = range(224, COUNTRY.x1 + 46);
    const z = rand() < 0.55 ? range(-250, -52) : range(158, COUNTRY.z1 + 46);
    // деревья растут рощами
    if (Math.sin(x * 0.061) + Math.cos(z * 0.053) + Math.sin((x + z) * 0.029) < 0.25 && x < COUNTRY.x1 && z > COUNTRY.z0 && z < COUNTRY.z1) continue;
    if (inOldCountry(x, z) || inLake(x, z, 3) || roadDist(x, z) < 8.5 || reserved.some(([a, c, r]) => Math.hypot(x - a, z - c) < r)) continue;
    b.place(pick(["pine", "pine", "birch", "oak"]), x, height(x, z), z, rand() * 6, range(0.8, 1.5));
    if (x < COUNTRY.x1 && z > COUNTRY.z0 && z < COUNTRY.z1) world.circle(x, z, 0.45);
  }
  // камни и цветы
  for (let i = 0; i < 700; i++) {
    const x = range(226, COUNTRY.x1);
    const z = rand() < 0.5 ? range(COUNTRY.z0, -52) : range(158, COUNTRY.z1);
    if (inLake(x, z, 2) || roadDist(x, z) < 6) continue;
    const y = height(x, z);
    if (rand() < 0.2) b.box(x, y, z, range(0.5, 1.4), range(0.3, 0.8), range(0.5, 1.2), rgb(0x9a968c), GROUND.stone, rand() * 3);
    else b.cone(x, y, z, 0.25, range(0.35, 0.6), 5, rgb(pick([0xf43f5e, 0xfacc15, 0xf8fafc, 0x8b5cf6, 0x60a5fa])));
  }

  // ---------- техника на просёлках: тракторы и телеги ----------
  const dirt = EDGES.filter((e) => e.dirt);
  dirt.forEach((e, i) => {
    const g = new THREE.Group();
    if (i % 2) {
      const c = i % 4 === 1 ? 0xc0392b : 0x2e7d32;
      part(g, lam(c), 0, 1.1, 0.7, 1.1, 0.8, 1.7);
      part(g, lam(0x2b3440), 0, 1.9, -0.5, 1.4, 1.3, 1.3);
      part(g, lam(c), 0, 2.65, -0.5, 1.6, 0.18, 1.5);
      part(g, lam(0x3a404a), 0.3, 1.9, 1.3, 0.14, 0.8, 0.14);
      for (const s of [-0.85, 0.85]) {
        part(g, lam(0x17191d), s, 0.75, -0.7, 0.4, 1.5, 1.5);
        part(g, lam(0x17191d), s * 0.85, 0.42, 1.25, 0.3, 0.84, 0.84);
      }
    } else {
      part(g, lam(0x9a6b4a), 0, 0.8, -1.1, 1.6, 0.4, 2.2);
      part(g, lam(0xd9a11e), 0, 1.35, -1.1, 1.4, 0.7, 1.9);
      for (const s of [-0.85, 0.85]) part(g, lam(0x4a2c1a), s, 0.5, -1.1, 0.14, 1, 1);
      part(g, lam(0x7c4a2d), 0, 1.15, 1.3, 0.7, 0.75, 1.6);
      part(g, lam(0x7c4a2d), 0, 1.75, 2.1, 0.4, 0.8, 0.45);
      for (const s of [-0.22, 0.22]) for (const z of [0.7, 1.9]) part(g, lam(0x3a2314), s, 0.4, z, 0.16, 0.8, 0.16);
    }
    group.add(g);
    anim.push((t) => {
      const u = (t * (i % 2 ? 2.6 : 1.6)) / e.len + i * 0.37;
      const back = Math.floor(u) % 2 === 1;
      const p = pointOn(e, (back ? 1 - (u % 1) : u % 1) * e.len);
      const side = back ? -3.4 : 3.4;
      const x = p.x - p.dz * side;
      const z = p.z + p.dx * side;
      g.position.set(x, height(x, z) + 0.2, z);
      g.rotation.y = Math.atan2(back ? -p.dx : p.dx, back ? -p.dz : p.dz);
    });
  });

  group.add(b.build());
  return { group, animate: (t: number) => anim.forEach((f) => f(t)) };
}
