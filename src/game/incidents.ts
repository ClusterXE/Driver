// Дорожные происшествия (пробки, аварии, ремонт, стадо…) и внезапные сюрпризы на пути.
import * as THREE from "three";
import { buildCar, cityMaterial } from "./assets";
import type { City } from "./city";
import type { Obstacle } from "./collision";
import { EDGES, RAIL_X, RIVER, ROAD_HALF, height, pointOn, type V2 } from "./map";
import { legKey, project, roadCost, type Dir } from "./nav";
import type { Npc, Traffic } from "./traffic";

export type IncidentType = "jam" | "crash" | "pileup" | "works" | "spill" | "geyser" | "herd";
export type SurpriseType = "dog" | "ball" | "cash" | "ambulance" | "chase" | "tire" | "cart" | "moose" | "fireworks";

const INFO: Record<IncidentType, { title: string; icon: string; crawl: number; cost: number }> = {
  jam: { title: "Пробка", icon: "🚗", crawl: 2.6, cost: 90 },
  crash: { title: "Авария на дороге", icon: "💥", crawl: 3, cost: 70 },
  pileup: { title: "Массовая авария", icon: "🚒", crawl: 2.2, cost: 110 },
  works: { title: "Ремонт полотна", icon: "🚧", crawl: 4.5, cost: 40 },
  spill: { title: "Грузовик рассыпал апельсины", icon: "🍊", crawl: 4.5, cost: 40 },
  geyser: { title: "Прорвало трубу", icon: "⛲", crawl: 5, cost: 40 },
  herd: { title: "Коровы сбежали с ярмарки", icon: "🐄", crawl: 6, cost: 50 },
};

export interface Incident {
  id: number;
  type: IncidentType;
  title: string;
  icon: string;
  where: string;
  edge: number;
  dir: Dir;
  x: number;
  z: number;
  ux: number;
  uz: number;
  half: number;
  ttl: number;
  group: THREE.Group;
  obstacles: Obstacle[];
  cars: Npc[];
  animals: Animal[];
  update?: (t: number, dt: number) => void;
}

/** всё живое и катящееся, что может оказаться на дороге */
export interface Animal {
  x: number;
  z: number;
  kind: "cow" | "dog" | "ball" | "tire" | "cart" | "moose";
  g: THREE.Group;
  hit: number;
  from: V2;
  to: V2;
  k: number;
  speed: number;
  wait: number;
}

interface Flyer {
  type: SurpriseType;
  g: THREE.Group;
  x: number;
  z: number;
  vx: number;
  vz: number;
  ttl: number;
}

const mats = new Map<number, THREE.MeshLambertMaterial>();
const lam = (c: number) => mats.get(c) ?? mats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c)!;
const unit = new THREE.BoxGeometry(1, 1, 1);
const ball = new THREE.IcosahedronGeometry(1, 1);
function box(g: THREE.Object3D, c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const m = new THREE.Mesh(unit, lam(c));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  g.add(m);
  return m;
}
function orb(g: THREE.Object3D, c: number, x: number, y: number, z: number, r: number) {
  const m = new THREE.Mesh(ball, lam(c));
  m.position.set(x, y, z);
  m.scale.setScalar(r);
  g.add(m);
  return m;
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

function animalMesh(kind: Animal["kind"]) {
  const g = new THREE.Group();
  if (kind === "cow") {
    box(g, 0xf8fafc, 0, 1, 0, 0.9, 0.9, 1.9);
    box(g, 0x1f2937, 0.02, 1.15, -0.3, 0.92, 0.5, 0.6);
    box(g, 0xf8fafc, 0, 1.45, 1.15, 0.6, 0.6, 0.6);
    box(g, 0xf9a8d4, 0, 1.3, 1.5, 0.4, 0.3, 0.15);
    for (const x of [-0.3, 0.3]) for (const z of [-0.7, 0.7]) box(g, 0x1f2937, x, 0.3, z, 0.2, 0.6, 0.2);
  } else if (kind === "dog") {
    box(g, 0xb45309, 0, 0.55, 0, 0.4, 0.4, 0.9);
    box(g, 0xb45309, 0, 0.85, 0.55, 0.38, 0.38, 0.38);
    box(g, 0x451a03, 0, 0.95, -0.5, 0.1, 0.4, 0.1);
    for (const x of [-0.13, 0.13]) for (const z of [-0.3, 0.3]) box(g, 0x451a03, x, 0.18, z, 0.1, 0.36, 0.1);
  } else if (kind === "tire") {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.22, 8, 16), lam(0x111827));
    wheel.rotation.y = Math.PI / 2;
    wheel.position.y = 0.75;
    g.add(wheel);
  } else if (kind === "cart") {
    box(g, 0x9ca3af, 0, 0.8, 0, 0.7, 0.6, 1);
    box(g, 0xef4444, 0, 1.2, -0.55, 0.75, 0.1, 0.1);
    for (const x of [-0.3, 0.3]) for (const z of [-0.4, 0.4]) box(g, 0x111827, x, 0.2, z, 0.12, 0.4, 0.12);
  } else if (kind === "moose") {
    box(g, 0x78350f, 0, 1.5, 0, 0.9, 1, 2);
    box(g, 0x78350f, 0, 2.3, 1.2, 0.55, 0.6, 0.8);
    for (const x of [-0.65, 0.65]) box(g, 0xfde68a, x, 2.85, 1.1, 0.8, 0.12, 0.5);
    for (const x of [-0.3, 0.3]) for (const z of [-0.75, 0.75]) box(g, 0x451a03, x, 0.5, z, 0.18, 1, 0.18);
  } else {
    orb(g, 0xef4444, 0, 0.5, 0, 0.5);
    orb(g, 0xffffff, 0, 0.5, 0, 0.35).scale.set(0.52, 0.15, 0.52);
  }
  return g;
}

export class Incidents {
  list: Incident[] = [];
  /** час пик и непогода учащают пробки и аварии */
  intensity = 1;
  /** во время школы и заданий новых происшествий нет */
  calm = false;
  private animals: Animal[] = [];
  private flyers: Flyer[] = [];
  private group = new THREE.Group();
  private carMat = cityMaterial();
  private city: City;
  private traffic: Traffic;
  private nextId = 1;
  private spawnT = 14;
  private surpriseT = 18;
  private time = 0;

  constructor(scene: THREE.Scene, city: City, traffic: Traffic) {
    this.city = city;
    this.traffic = traffic;
    scene.add(this.group);
    traffic.limit = (x, z, h) => this.limit(x, z, h);
  }

  private zone(x: number, z: number) {
    return this.list.find((i) => {
      const along = (x - i.x) * i.ux + (z - i.z) * i.uz;
      const lat = (x - i.x) * -i.uz + (z - i.z) * i.ux;
      return Math.abs(along) < i.half && Math.abs(lat) < ROAD_HALF + 0.5;
    });
  }

  /** Происшествие, в зоне которого находится машина, едущая с курсом heading */
  affecting(x: number, z: number, heading: number) {
    const i = this.zone(x, z);
    if (!i) return null;
    const dot = (Math.sin(heading) * i.ux + Math.cos(heading) * i.uz) * i.dir;
    // пробка стоит только в одну сторону
    return i.type === "jam" && dot < 0.5 ? null : i;
  }

  limit(x: number, z: number, heading: number) {
    const i = this.affecting(x, z, heading);
    if (!i) return Infinity;
    const crawl = INFO[i.type].crawl;
    // в пробке — «поехали-встали»
    return i.type === "jam" ? crawl * (0.55 + 0.45 * Math.sin(this.time * 0.9 + (x + z) * 0.12)) + 0.5 : crawl;
  }

  grip(x: number, z: number) {
    const i = this.zone(x, z);
    return i?.type === "geyser" ? 0.6 : i?.type === "spill" ? 0.8 : 1;
  }

  /** коровы, собаки и мячи, находящиеся сейчас на проезжей части */
  blockers() {
    return this.animals.filter((a) => a.k > 0.04 && a.k < 0.96);
  }

  private animal(kind: Animal["kind"], from: V2, to: V2, speed: number, wait: number) {
    const a: Animal = { x: from.x, z: from.z, kind, g: animalMesh(kind), hit: 0, from, to, k: 0, speed, wait };
    a.g.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    a.g.position.set(a.x, height(a.x, a.z), a.z);
    this.group.add(a.g);
    this.animals.push(a);
    return a;
  }

  spawn(player: V2, avoid: number[], type: IncidentType = pick<IncidentType>(["jam", "jam", "jam", "crash", "crash", "pileup", "works", "spill", "geyser", "herd"])): Incident | null {
    const streets = EDGES.filter((e) => e.kind === "street" && e.len >= 44 && !avoid.includes(e.id));
    let found: { edge: number; dir: Dir; x: number; z: number; dx: number; dz: number; len: number; where: string } | null = null;
    for (let k = 0; k < 60 && !found; k++) {
      const e = pick(streets);
      const p = pointOn(e, e.len / 2);
      const d = Math.hypot(p.x - player.x, p.z - player.z);
      // чаще всего — там, где игрок это увидит
      if (d < 55 || (k < 35 && d > 150)) continue;
      if (Math.abs(p.x - RAIL_X) < 36 || (p.z > RIVER.z0 - 8 && p.z < RIVER.z1 + 8)) continue;
      if (this.list.some((i) => Math.hypot(i.x - p.x, i.z - p.z) < 48)) continue;
      found = { edge: e.id, dir: Math.random() < 0.5 ? 1 : -1, x: p.x, z: p.z, dx: p.dx, dz: p.dz, len: e.len, where: e.name };
    }
    if (!found) return null;
    const info = INFO[type];
    const half = type === "jam" ? Math.min(found.len / 2 - 6, 30) : type === "pileup" ? 16 : 13;
    const inc: Incident = {
      id: this.nextId++, type, title: info.title, icon: info.icon, where: found.where, edge: found.edge, dir: found.dir,
      x: found.x, z: found.z, ux: found.dx, uz: found.dz, half, ttl: rnd(70, 130), group: new THREE.Group(), obstacles: [], cars: [], animals: [],
    };
    this.build(inc, found.len);
    this.group.add(inc.group);
    this.list.push(inc);
    this.refreshCost();
    return inc;
  }

  private build(inc: Incident, len: number) {
    const g = inc.group;
    const y = height(inc.x, inc.z);
    g.position.set(inc.x, y + 0.05, inc.z);
    // локальные координаты: z — вдоль дороги, x — поперёк
    g.rotation.y = Math.atan2(inc.ux, inc.uz);
    const world = (x: number, z: number) => ({ x: inc.x + inc.uz * x + inc.ux * z, z: inc.z - inc.ux * x + inc.uz * z });
    const solid = (x: number, z: number, r: number) => {
      const p = world(x, z);
      inc.obstacles.push(this.city.world.circle(p.x, p.z, r));
    };
    const car = (name: string, x: number, z: number, ry: number) => {
      const c = buildCar(name, this.carMat);
      c.group.position.set(x, 0, z);
      c.group.rotation.y = ry;
      g.add(c.group);
      solid(x, z, 0.9);
      return c.group;
    };
    const queue = (dir: Dir, n: number, from: number) => {
      for (let k = 0; k < n; k++) {
        const s = from - k * 7.5;
        if (s < 9) break;
        inc.cars.push(this.traffic.addQueued(pick(["car_sedan", "car_hatchback", "compact", "van", "car_stationwagon"]), { edge: inc.edge, dir }, s));
      }
    };

    switch (inc.type) {
      case "jam":
        queue(inc.dir, 11, len / 2 + inc.half - 2);
        break;
      case "crash": {
        car("car_sedan", 0.3, 1.6, 0.9);
        car("car_hatchback", -0.4, -1.8, -0.7);
        const police = car("car_police", 0, -6.5, 0);
        const beacon = box(police, 0x2563eb, 0, 2.2, 0, 1, 0.22, 0.35);
        const smoke = Array.from({ length: 6 }, () => orb(g, 0x6b7280, 0, 1.5, 1.6, 0.4));
        inc.update = (t) => {
          beacon.material = lam(Math.sin(t * 12) > 0 ? 0x2563eb : 0xef4444);
          smoke.forEach((s, k) => {
            const q = (t * 0.35 + k / 6) % 1;
            s.position.set(q * 1.5, 1.4 + q * 5, 1.6);
            s.scale.setScalar(0.25 + q);
          });
        };
        queue(1, 2, len / 2 - 11);
        queue(-1, 2, len / 2 - 11);
        break;
      }
      case "pileup": {
        car("car_sedan", 1.2, 3.4, 2.2);
        car("car_hatchback", -0.9, 0.6, -0.9);
        const flipped = car("compact", 0.6, -2.6, 0.5);
        flipped.rotation.z = Math.PI;
        flipped.position.y = 2;
        const truck = car("van", -0.6, 6.4, 1.4);
        const police = car("car_police", 0.4, -8, 0.3);
        const beacon = box(police, 0x2563eb, 0, 2.2, 0, 1, 0.22, 0.35);
        const beacon2 = box(truck, 0xef4444, 0, 2.6, 0, 1, 0.22, 0.35);
        const smoke = Array.from({ length: 9 }, () => orb(g, 0x4b5563, 0, 1.5, 0, 0.4));
        const fire = Array.from({ length: 4 }, (_, k) => box(g, k % 2 ? 0xf97316 : 0xfacc15, 1.2 + (k - 2) * 0.3, 1.4, 3.4, 0.35, 0.9, 0.35));
        for (let k = 0; k < 26; k++) box(g, 0x9ca3af, rnd(-4, 4), 0.1, rnd(-8, 8), 0.2, 0.08, 0.3);
        inc.update = (t) => {
          const on = Math.sin(t * 12) > 0;
          beacon.material = lam(on ? 0x2563eb : 0xef4444);
          beacon2.material = lam(on ? 0xef4444 : 0x2563eb);
          fire.forEach((m, k) => (m.scale.y = 0.6 + Math.abs(Math.sin(t * 11 + k)) * 0.9));
          smoke.forEach((m, k) => {
            const q = (t * 0.3 + k / 9) % 1;
            m.position.set(1.2 + q * 2, 1.6 + q * 7, 3.4);
            m.scale.setScalar(0.3 + q * 1.4);
          });
        };
        queue(1, 4, len / 2 - 13);
        queue(-1, 4, len / 2 - 13);
        break;
      }
      case "works": {
        for (let k = -4; k <= 4; k++) {
          const x = Math.abs(k) === 4 ? 0 : 0.8 * (k % 2 ? 1 : -1);
          box(g, 0xf97316, x, 0.45, k * 1.7, 0.35, 0.9, 0.35);
          box(g, 0xffffff, x, 0.55, k * 1.7, 0.4, 0.14, 0.4);
          solid(x, k * 1.7, 0.3);
        }
        const roller = new THREE.Group();
        box(roller, 0xfacc15, 0, 1.2, 0, 1, 1, 2);
        box(roller, 0x374151, 0, 0.5, 1.1, 1.2, 0.9, 0.8);
        box(roller, 0x374151, 0, 0.5, -1.1, 1.2, 0.9, 0.8);
        g.add(roller);
        inc.update = (t) => (roller.position.z = Math.sin(t * 0.7) * 3);
        break;
      }
      case "spill": {
        const truck = car("van", 0.2, -5, 1.1);
        truck.rotation.z = 0.18;
        for (let k = 0; k < 70; k++) orb(g, 0xfb923c, rnd(-4.2, 4.2), 0.2, rnd(-4, 7), 0.22);
        for (let k = 0; k < 6; k++) box(g, 0xa16207, rnd(-2, 2), 0.3, rnd(-3, 4), 0.8, 0.5, 0.8).rotation.y = rnd(0, 3);
        break;
      }
      case "geyser": {
        box(g, 0x111827, 0, 0.05, 0, 2, 0.1, 2);
        const puddle = new THREE.Mesh(new THREE.CircleGeometry(5.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.35, depthWrite: false }));
        puddle.position.y = 0.08;
        g.add(puddle);
        const drops = Array.from({ length: 46 }, () => orb(g, 0xbae6fd, 0, 0, 0, 0.25));
        inc.update = (t) =>
          drops.forEach((d, k) => {
            const q = (t * 0.9 + k / drops.length) % 1;
            const a = k * 2.4;
            d.position.set(Math.cos(a) * q * 3, 9 * 4 * q * (1 - q), Math.sin(a) * q * 3);
          });
        break;
      }
      case "herd":
        for (let k = 0; k < 4; k++) {
          const off = (k - 1.5) * 3.2;
          inc.animals.push(this.animal("cow", world(-6.8, off), world(6.8, off + rnd(-1.5, 1.5)), rnd(1.3, 1.9), k * 1.2));
        }
        break;
    }
  }

  private destroy(inc: Incident) {
    this.group.remove(inc.group);
    inc.obstacles.forEach((o) => this.city.world.remove(o));
    inc.cars.forEach((c) => (c.expired = true));
    this.animals = this.animals.filter((a) => !inc.animals.includes(a));
    inc.animals.forEach((a) => this.group.remove(a.g));
    this.list = this.list.filter((i) => i !== inc);
    this.refreshCost();
  }

  private refreshCost() {
    roadCost.clear();
    for (const i of this.list)
      for (const dir of i.type === "jam" ? [i.dir] : ([1, -1] as Dir[])) roadCost.set(legKey(i.edge, dir), INFO[i.type].cost);
  }

  clear() {
    [...this.list].forEach((i) => this.destroy(i));
    this.animals.forEach((a) => this.group.remove(a.g));
    this.animals = [];
    this.flyers.forEach((f) => this.group.remove(f.g));
    this.flyers = [];
    this.spawnT = 14;
  }

  /** Внезапный сюрприз перед игроком. Возвращает тип, если получилось */
  private surprise(player: { x: number; z: number; h: number; speed: number }): SurpriseType | null {
    const pr = project(player);
    const e = EDGES[pr.edge];
    if ((e.kind !== "street" && e.kind !== "road") || pr.dist > ROAD_HALF) return null;
    const fwd = Math.sin(player.h) * pr.dx + Math.cos(player.h) * pr.dz >= 0 ? 1 : -1;
    const dx = pr.dx * fwd;
    const dz = pr.dz * fwd;
    const type = e.kind === "road"
      ? pick<SurpriseType>(["moose", "moose", "tire", "cash", "fireworks"])
      : pick<SurpriseType>(["dog", "ball", "cash", "cash", "ambulance", "chase", "tire", "cart", "fireworks"]);
    const centre = pointOn(e, pr.s);
    const at = (ahead: number, side: number) => ({ x: centre.x + dx * ahead - dz * side, z: centre.z + dz * ahead + dx * side });
    const room = fwd > 0 ? e.len - pr.s : pr.s;

    if (type === "fireworks") {
      // только зрелище: салют рисует движок
    } else if (type === "dog" || type === "ball" || type === "tire" || type === "cart" || type === "moose") {
      if (room < 32) return null;
      const s = Math.random() < 0.5 ? 1 : -1;
      this.animal(type, at(26, s * 6.8), at(27, -s * 6.8), { dog: 6, ball: 4, tire: 7, cart: 4.5, moose: 2.8 }[type], 0);
    } else if (type === "cash") {
      if (room < 34) return null;
      const p = at(28, 2.4);
      const g = new THREE.Group();
      orb(g, 0x22c55e, 0, 0.9, 0, 0.75);
      box(g, 0xfacc15, 0, 1.7, 0, 0.5, 0.35, 0.5);
      g.position.set(p.x, height(p.x, p.z), p.z);
      this.group.add(g);
      this.flyers.push({ type, g, x: p.x, z: p.z, vx: 0, vz: 0, ttl: 22 });
    } else {
      // скорая или погоня проносятся по встречной полосе
      if (room < 40) return null;
      const runners = type === "chase" ? (["car_sedan", "car_police"] as const) : (["van"] as const);
      runners.forEach((name, k) => {
        const g = new THREE.Group();
        const c = buildCar(name, this.carMat);
        g.add(c.group);
        box(g, k || type === "ambulance" ? 0x2563eb : 0x111827, 0, 2.7, 0, 1.2, 0.3, 0.45).name = "beacon";
        if (type === "ambulance") {
          box(g, 0xef4444, 0, 2.95, -1.2, 1.1, 0.1, 0.35);
          box(g, 0xef4444, 0, 2.95, -1.2, 0.35, 0.1, 1.1);
        }
        const p = at(Math.min(room, 55) + k * 11, -2.4);
        g.rotation.y = Math.atan2(-dx, -dz);
        g.position.set(p.x, height(p.x, p.z), p.z);
        this.group.add(g);
        this.flyers.push({ type, g, x: p.x, z: p.z, vx: -dx * 22, vz: -dz * 22, ttl: 5 });
      });
    }
    return type;
  }

  update(
    dt: number,
    time: number,
    player: { x: number; z: number; h: number; speed: number },
    avoid: number[],
    on: {
      incident: (i: Incident) => void;
      surprise: (s: SurpriseType) => void;
      cash: () => void;
      hit: (kind: Animal["kind"]) => void;
    },
  ) {
    this.time = time;
    if (!this.calm) this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = rnd(8, 14) / this.intensity;
      if (this.list.length < Math.round(4 + this.intensity * 2)) {
        const rush: IncidentType[] = ["jam", "jam", "jam", "crash", "crash", "pileup"];
        const i = this.spawn(player, avoid, this.intensity > 1.2 && Math.random() < 0.7 ? pick(rush) : undefined);
        if (i) on.incident(i);
      }
    }
    for (const i of [...this.list]) {
      i.ttl -= dt;
      i.update?.(time, dt);
      if (i.ttl <= 0 && Math.hypot(i.x - player.x, i.z - player.z) > 65) this.destroy(i);
    }

    this.surpriseT -= dt;
    if (!this.calm && this.surpriseT <= 0 && Math.abs(player.speed) > 4) {
      const s = this.surprise(player);
      this.surpriseT = s ? rnd(18, 34) : 2;
      if (s) on.surprise(s);
    }

    for (const a of [...this.animals]) {
      a.hit = Math.max(0, a.hit - dt);
      const near = Math.hypot(a.x - player.x, a.z - player.z);
      if (a.wait > 0) a.wait -= dt;
      else {
        const len = Math.hypot(a.to.x - a.from.x, a.to.z - a.from.z);
        a.k = Math.min(1, a.k + (a.speed * dt) / len);
        a.x = a.from.x + (a.to.x - a.from.x) * a.k;
        a.z = a.from.z + (a.to.z - a.from.z) * a.k;
        if (a.kind === "ball" || a.kind === "tire") a.g.children[0].rotation.x += dt * 8;
        if (a.k >= 1) {
          if (a.kind === "cow") {
            // постояли на обочине — и обратно
            [a.from, a.to] = [a.to, a.from];
            a.k = 0;
            a.wait = rnd(5, 10);
            a.g.rotation.y += Math.PI;
          } else if (near > 30) {
            this.group.remove(a.g);
            this.animals.splice(this.animals.indexOf(a), 1);
            continue;
          }
        }
      }
      const hop = a.wait <= 0 && a.k < 1 ? Math.abs(Math.sin(time * (a.kind === "cow" ? 5 : 12))) * (a.kind === "ball" ? 0.8 : 0.12) : 0;
      a.g.position.set(a.x, height(a.x, a.z) + hop, a.z);
      if (near < (a.kind === "cow" || a.kind === "moose" ? 2.4 : 1.8) && !a.hit && Math.abs(player.speed) > 2.5) {
        a.hit = 4;
        on.hit(a.kind);
      }
    }

    for (const f of [...this.flyers]) {
      f.ttl -= dt;
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      let done = f.ttl <= 0;
      if (f.type === "cash") {
        f.g.rotation.y = time * 2;
        f.g.position.y = height(f.x, f.z) + Math.abs(Math.sin(time * 3)) * 0.4;
        if (Math.hypot(f.x - player.x, f.z - player.z) < 3.4) {
          on.cash();
          done = true;
        }
      } else {
        f.g.position.set(f.x, height(f.x, f.z), f.z);
        const beacon = f.g.getObjectByName("beacon") as THREE.Mesh;
        beacon.material = lam(Math.sin(time * 14) > 0 ? 0x2563eb : 0xef4444);
      }
      if (done) {
        this.group.remove(f.g);
        this.flyers.splice(this.flyers.indexOf(f), 1);
      }
    }
  }
}
