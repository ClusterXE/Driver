// Городская жизнь: прохожие, дети, велосипедисты и сменяющиеся события.
import * as THREE from "three";
import { buildCar, cityMaterial, model } from "./assets";
import type { City, Anchor } from "./city";
import type { Obstacle } from "./collision";
import { CLOTHES, Crowd, person, type Person } from "./crowd";
import { EDGES, RAIL_X, RIVER, X, YARDS, cellRect, height, isWater, onRoadway, pointOn, pushOffRoad, type V2 } from "./map";
import { PITCH } from "./landmarks";

export interface CityEvent {
  id: number;
  type: EventType;
  title: string;
  icon: string;
  where: string;
  x: number;
  z: number;
  ttl: number;
  group: THREE.Group;
  people: Person[];
  obstacles: Obstacle[];
  update?: (t: number, dt: number) => void;
}

export type EventType =
  | "festival" | "market" | "concert" | "fire" | "accident" | "roadworks" | "wedding" | "rally"
  | "marathon" | "filming" | "icecream" | "camp" | "yoga" | "carmeet" | "parade" | "dogshow" | "flashmob" | "fishing" | "magician" | "skaters" | "premiere" | "pillows" | "robbery";

const INFO: Record<EventType, { title: string; icon: string; at: Anchor["kind"][] }> = {
  festival: { title: "Фестиваль еды", icon: "🎪", at: ["plaza", "park", "promenade"] },
  market: { title: "Фермерская ярмарка", icon: "🥕", at: ["plaza", "lot"] },
  concert: { title: "Уличный концерт", icon: "🎸", at: ["plaza", "park", "promenade"] },
  fire: { title: "Пожар", icon: "🔥", at: ["curb"] },
  accident: { title: "ДТП", icon: "🚨", at: ["curb"] },
  roadworks: { title: "Дорожные работы", icon: "🚧", at: ["curb"] },
  wedding: { title: "Свадьба", icon: "💍", at: ["park", "promenade", "plaza"] },
  rally: { title: "Митинг", icon: "📣", at: ["plaza", "lot"] },
  marathon: { title: "Марафон", icon: "🏃", at: ["promenade"] },
  filming: { title: "Киносъёмки", icon: "🎬", at: ["lot", "plaza", "forest", "promenade"] },
  icecream: { title: "Фургон мороженого", icon: "🍦", at: ["park", "promenade"] },
  camp: { title: "Туристы у костра", icon: "🏕️", at: ["forest", "park"] },
  yoga: { title: "Йога на траве", icon: "🧘", at: ["park", "forest"] },
  carmeet: { title: "Автовстреча", icon: "🏎️", at: ["lot"] },
  parade: { title: "Карнавальное шествие", icon: "🎉", at: ["plaza", "park"] },
  dogshow: { title: "Выставка собак", icon: "🐕", at: ["park", "forest"] },
  flashmob: { title: "Флешмоб", icon: "💃", at: ["plaza", "lot", "park"] },
  fishing: { title: "Соревнования рыбаков", icon: "🎣", at: ["promenade"] },
  magician: { title: "Фокусник парит над площадью", icon: "🎩", at: ["plaza", "park", "lot"] },
  skaters: { title: "Скейт-баттл", icon: "🛹", at: ["lot", "plaza", "promenade"] },
  premiere: { title: "Кинопремьера", icon: "🌟", at: ["plaza", "lot"] },
  pillows: { title: "Бой подушками", icon: "🪶", at: ["plaza", "park"] },
  robbery: { title: "Ограбление!", icon: "🚔", at: ["curb"] },
};

const lamCache = new Map<number, THREE.MeshLambertMaterial>();
const lam = (c: number) => {
  let m = lamCache.get(c);
  if (!m) lamCache.set(c, (m = new THREE.MeshLambertMaterial({ color: c })));
  return m;
};
const basicCache = new Map<number, THREE.MeshBasicMaterial>();
const glow = (c: number) => {
  let m = basicCache.get(c);
  if (!m) basicCache.set(c, (m = new THREE.MeshBasicMaterial({ color: c })));
  return m;
};
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCone = new THREE.ConeGeometry(1, 1, 8);
const unitBall = new THREE.IcosahedronGeometry(1, 1);

function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.y = ry;
  m.castShadow = true;
  g.add(m);
  return m;
}
const box = (g: THREE.Object3D, c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) => mesh(g, unitBox, lam(c), x, y, z, sx, sy, sz, ry);
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class CityLife {
  events: CityEvent[] = [];
  private nextId = 1;
  private city: City;
  private crowd: Crowd;
  private group = new THREE.Group();
  private carMat = cityMaterial();
  private cyclists: { g: THREE.Group; rider: Person; pts: V2[]; seg: number; dir: 1 | -1; v: number }[] = [];
  private balloons: THREE.Group[] = [];
  private birds: THREE.Group[] = [];
  private t = 4;

  constructor(scene: THREE.Scene, city: City, crowd: Crowd) {
    this.city = city;
    this.crowd = crowd;
    scene.add(this.group);
    this.populate();
    for (let k = 0; k < 17; k++) this.spawn(null);
  }

  private populate() {
    const add = (p: Person) => this.crowd.add(p);
    const streets = EDGES.filter((e) => e.kind === "street" && e.len > 30);
    // прохожие на тротуарах
    for (let k = 0; k < 190; k++) {
      const e = streets[(k * 7) % streets.length];
      const side = k % 2 ? 1 : -1;
      const o = side * rnd(5.9, 7.2);
      const at = (s: number) => {
        const p = pointOn(e, s);
        return { x: p.x - p.dz * o, z: p.z + p.dx * o };
      };
      const a = at(9);
      const b = at(e.len - 9);
      if (isWater(a.x, a.z) || isWater(b.x, b.z) || (a.x - RAIL_X) * (b.x - RAIL_X) < 0) continue;
      const s = rnd(9, e.len - 9);
      const p = at(s);
      add(person(p.x, p.z, { pose: k % 11 === 0 ? "run" : "walk", path: [a, b], seg: k % 3 ? 1 : 0, dir: k % 3 ? 1 : -1, dog: k % 13 === 0 }));
    }
    // пешеходные переходы
    this.city.crosswalks.forEach((c, i) => {
      if (i % 2) return;
      const a = { x: c.x + (c.alongX ? 0 : -6.4), z: c.z + (c.alongX ? -6.4 : 0) };
      const b = { x: c.x + (c.alongX ? 0 : 6.4), z: c.z + (c.alongX ? 6.4 : 0) };
      add(person(a.x, a.z, { pose: "cross", path: [a, b], wait: rnd(0, 14), signal: c.node >= 0 ? { node: c.node, alongX: c.alongX } : undefined, speed: 1.7 }));
    });
    // гуляющие в парке и по набережным
    for (const e of EDGES.filter((q) => q.kind === "park")) {
      for (let k = 0; k < 4; k++) {
        const o = (k % 2 ? 1 : -1) * rnd(1.8, 2.6);
        const path = e.pts.map((p, i) => {
          const q = e.pts[Math.min(i + 1, e.pts.length - 1)];
          const r = e.pts[Math.max(i - 1, 0)];
          const l = Math.hypot(q.x - r.x, q.z - r.z) || 1;
          return { x: p.x - ((q.z - r.z) / l) * o, z: p.z + ((q.x - r.x) / l) * o };
        });
        // аллеи начинаются на перекрёстках — туда гуляющих не пускаем
        const safe = path.filter((p) => !onRoadway(p.x, p.z, 6.5));
        if (safe.length < 2) continue;
        const i = Math.floor(rnd(0, safe.length - 1));
        add(person(safe[i].x, safe[i].z, { pose: "walk", path: safe, seg: i + 1, speed: rnd(0.8, 1.4), dog: k === 0, color: pick(CLOTHES) }));
      }
    }
    for (const z of [RIVER.z0 - 8.5, RIVER.z1 + 7])
      for (let x = -220; x < 180; x += 13) {
        if (Math.abs(x - RAIL_X) < 10) continue;
        let left = x;
        let right = x + 12;
        // не заходим на дороги мостов
        for (const bx of X) {
          if (Math.abs(left - bx) < 9) left = bx + 9;
          if (Math.abs(right - bx) < 9) right = bx - 9;
        }
        if (z > RIVER.z1 && right > 84 && left < 100) continue; // не по воде канала
        if (right - left < 4) continue;
        add(person(rnd(left, right), z + rnd(-1, 1), { pose: "walk", path: [{ x: left, z }, { x: right, z }], speed: rnd(0.7, 1.3) }));
      }
    // дети во дворах
    for (const y of YARDS) {
      const r = cellRect(y.i, y.j);
      const cx = (r.x0 + r.x1) / 2;
      const cz = (r.z0 + r.z1) / 2;
      for (let k = 0; k < 4; k++) {
        const x = cx + (k < 2 ? 7 : -7) + rnd(-2, 2);
        const z = cz + (k % 2 ? 7 : -7) + rnd(-2, 2);
        add(person(x, z, { pose: "run", scale: 0.62, path: [{ x: x - 2, z }, { x, z: z + 2 }, { x: x + 2, z }, { x, z: z - 2 }], loop: true }));
      }
    }
    // пассажиры на платформе
    for (let k = 0; k < 10; k++) add(person(RAIL_X - 5.6 + rnd(-0.6, 0.8), 14 + k * 3, { h: Math.PI / 2, lift: 0.5 }));
    // АЗС и площадь
    for (let k = 0; k < 14; k++) add(person(-32 + Math.cos(k) * rnd(7, 16), 28 + Math.sin(k * 2.3) * rnd(7, 16), { pose: k % 2 ? "stand" : "sit" }));

    // велосипедисты
    // маршруты не пересекают проезжую часть
    const routes: V2[][] = [
      [{ x: -167, z: RIVER.z0 - 6 }, { x: -129, z: RIVER.z0 - 6 }],
      [{ x: 9, z: RIVER.z1 + 9 }, { x: 80, z: RIVER.z1 + 9 }],
      [{ x: 137, z: RIVER.z0 - 6 }, { x: 179, z: RIVER.z0 - 6 }],
      [{ x: 6.6, z: 65 }, { x: 6.6, z: 76 }, { x: 24, z: 104 }, { x: 24, z: 134 }, { x: 6.6, z: 160 }],
      [{ x: -129, z: 65 }, { x: -129, z: 111 }],
    ];
    // футболисты на стадионе
    for (let k = 0; k < 10; k++) {
      const x = PITCH.x + rnd(-10, 10);
      const z = PITCH.z + rnd(-6, 6);
      add(person(x, z, { pose: "run", color: k % 2 ? 0xef4444 : 0x3b82f6, loop: true, path: [{ x, z }, { x: PITCH.x + rnd(-10, 10), z: PITCH.z + rnd(-6, 6) }, { x: PITCH.x + rnd(-10, 10), z: PITCH.z + rnd(-6, 6) }] }));
    }
    routes.forEach((pts, i) => {
      for (let k = 0; k < 2; k++) {
        const g = new THREE.Group();
        const bike = new THREE.Mesh(model("bike").solid, this.carMat);
        bike.rotation.y = -Math.PI / 2;
        bike.castShadow = true;
        g.add(bike);
        this.group.add(g);
        const rider = person(pts[0].x, pts[0].z, { pose: "sit", lift: 0.45 });
        const q = k ? pts[pts.length - 1] : pts[0];
        rider.x = q.x;
        rider.z = q.z;
        add(rider);
        this.cyclists.push({ g, rider, pts, seg: k ? pts.length - 2 : 1, dir: k ? -1 : 1, v: 4 + ((i + k) % 3) });
      }
    });

    for (let k = 0; k < 3; k++) {
      const g = new THREE.Group();
      const col = [0xef4444, 0x3b82f6, 0xf59e0b][k];
      mesh(g, unitBall, lam(col), 0, 6, 0, 3.2, 3.8, 3.2);
      mesh(g, unitBall, lam(0xffffff), 0, 6, 0, 3.3, 1.1, 3.3);
      box(g, 0x7c4a25, 0, 0.6, 0, 1.2, 1, 1.2);
      g.traverse((o) => (o.castShadow = false));
      g.position.set(-150 + k * 140, 42, -90 + k * 80);
      g.scale.setScalar(0.55);
      this.balloons.push(g);
      this.group.add(g);
    }
    for (let k = 0; k < 4; k++) {
      const flock = new THREE.Group();
      for (let b = 0; b < 7; b++) {
        const bird = new THREE.Group();
        for (const s of [-1, 1]) {
          const w = new THREE.Mesh(unitBox, lam(0xf1f5f9));
          w.scale.set(0.22, 0.05, 0.65);
          w.position.z = s * 0.32;
          bird.add(w);
        }
        bird.position.set(-Math.abs(b - 3) * 1.2, 0, (b - 3) * 1.3);
        flock.add(bird);
      }
      this.birds.push(flock);
      this.group.add(flock);
    }
  }

  /** Добавляет новое событие вдали от игрока */
  spawn(player: V2 | null): CityEvent | null {
    const used = new Set(this.events.map((e) => e.type));
    let types = (Object.keys(INFO) as EventType[]).filter((t) => !used.has(t));
    if (!types.length) types = Object.keys(INFO) as EventType[];
    const type = pick(types);
    const info = INFO[type];
    const busy = (x: number, z: number) => this.events.some((e) => Math.hypot(e.x - x, e.z - z) < 30) || (player && Math.hypot(player.x - x, player.z - z) < 55);
    let spot: { x: number; z: number; where: string; dx: number; dz: number } | null = null;
    for (let k = 0; k < 200 && !spot; k++) {
      if (info.at.includes("curb")) {
        const streets = EDGES.filter((e) => e.kind === "street" && e.len > 45);
        const e = pick(streets);
        const s = rnd(16, e.len - 16);
        const p = pointOn(e, s);
        const side = Math.random() < 0.5 ? 1 : -1;
        const x = p.x - p.dz * side * 6;
        const z = p.z + p.dx * side * 6;
        if (Math.abs(x - RAIL_X) < 14 || isWater(x, z) || (z > RIVER.z0 - 10 && z < RIVER.z1 + 10) || busy(x, z)) continue;
        if (type === "fire") {
          // гореть должно настоящее здание сразу за тротуаром
          const bx = p.x - p.dz * side * 12;
          const bz = p.z + p.dx * side * 12;
          if (!this.city.footprints.some((f) => bx > f.x0 && bx < f.x1 && bz > f.z0 && bz < f.z1)) continue;
        }
        spot = { x, z, where: e.name, dx: p.dx * side, dz: p.dz * side };
      } else {
        const a = pick(this.city.anchors.filter((q) => info.at.includes(q.kind)));
        if (!a || busy(a.x, a.z)) continue;
        spot = { x: a.x, z: a.z, where: a.title, dx: 1, dz: 0 };
      }
    }
    if (!spot) return null;
    const ev: CityEvent = {
      id: this.nextId++, type, title: info.title, icon: info.icon, where: spot.where, x: spot.x, z: spot.z,
      ttl: rnd(110, 240), group: new THREE.Group(), people: [], obstacles: [],
    };
    ev.group.position.set(spot.x, height(spot.x, spot.z) + 0.12, spot.z);
    this.build(ev, spot.dx, spot.dz);
    // никто из участников не стоит и не ходит по проезжей части
    for (const p of ev.people) {
      pushOffRoad(p);
      p.path?.forEach((q) => pushOffRoad(q));
    }
    this.group.add(ev.group);
    this.crowd.add(...ev.people);
    this.events.push(ev);
    return ev;
  }

  private build(ev: CityEvent, dx: number, dz: number) {
    const g = ev.group;
    const P = (x: number, z: number, o: Partial<Person> = {}) => {
      const p = person(ev.x + x, ev.z + z, o);
      ev.people.push(p);
      return p;
    };
    const face = (x: number, z: number, tx = 0, tz = 0) => Math.atan2(tx - x, tz - z);
    const crowdRing = (n: number, r0: number, r1: number, pose: Person["pose"], cx = 0, cz = 0, a0 = 0, a1 = 6.28) => {
      for (let k = 0; k < n; k++) {
        const a = rnd(a0, a1);
        const r = rnd(r0, r1);
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r;
        P(x, z, { pose, h: face(x, z, cx, cz) });
      }
    };
    const stall = (x: number, z: number, color: number, goods: number) => {
      box(g, 0x9b6a43, x, 0.55, z, 2.6, 1.1, 1.2);
      for (const s of [-1.2, 1.2]) box(g, 0x6d4729, x + s, 1.4, z - 0.5, 0.12, 2.8, 0.12);
      for (let k = 0; k < 6; k++) box(g, k % 2 ? 0xffffff : color, x - 1.25 + k * 0.5, 2.85, z, 0.5, 0.18, 1.9);
      for (let k = 0; k < 5; k++) mesh(g, unitBall, lam(goods), x - 1 + k * 0.5, 1.25, z + 0.2, 0.2, 0.2, 0.2);
      P(x, z - 1.2, { pose: "work", h: 0, color: 0xffffff });
    };
    const car = (name: string, x: number, z: number, ry: number) => {
      const c = buildCar(name, this.carMat);
      c.group.position.set(x, 0, z);
      c.group.rotation.y = ry;
      g.add(c.group);
      return c.group;
    };
    const solid = (x: number, z: number, r: number) => ev.obstacles.push(this.city.world.circle(ev.x + x, ev.z + z, r));
    const along = Math.atan2(dx, dz);

    switch (ev.type) {
      case "festival": {
        [[-6, -4, 0xef4444, 0xf97316], [0, -6, 0xf59e0b, 0xeab308], [6, -4, 0x10b981, 0xef4444]].forEach(([x, z, c, q]) => stall(x, z, c, q));
        const balls: THREE.Mesh[] = [];
        for (let k = 0; k < 14; k++) balls.push(mesh(g, unitBall, lam(pick(CLOTHES)), rnd(-7, 7), rnd(3, 6), rnd(-5, 5), 0.4, 0.5, 0.4));
        crowdRing(16, 1.5, 7, "stand");
        crowdRing(8, 0.5, 4, "dance");
        ev.update = (t) => balls.forEach((b, i) => (b.position.y = 3.5 + (i % 4) * 0.7 + Math.sin(t * 1.5 + i) * 0.3));
        break;
      }
      case "market":
        [[-5, -3], [0, -3], [5, -3], [-5, 4], [5, 4]].forEach(([x, z], i) => stall(x, z, [0x10b981, 0x3b82f6, 0xef4444][i % 3], [0xf97316, 0xdc2626, 0x65a30d][i % 3]));
        for (let k = 0; k < 12; k++) P(rnd(-7, 7), rnd(-0.5, 2), { pose: "walk", path: [{ x: ev.x - 7, z: ev.z + rnd(-0.5, 2) }, { x: ev.x + 7, z: ev.z + rnd(-0.5, 2) }], speed: rnd(0.5, 1) });
        break;
      case "concert": {
        box(g, 0x2b2f38, 0, 0.3, -5, 8, 0.6, 3.6);
        for (const s of [-4.4, 4.4]) box(g, 0x111318, s, 1.3, -5, 1, 2.6, 1);
        for (const s of [-4, 4]) box(g, 0x9aa3ad, s, 2.4, -6.6, 0.15, 4.8, 0.15);
        box(g, 0x9aa3ad, 0, 4.7, -6.6, 8, 0.15, 0.15);
        const lights = [0xff3b7f, 0x3bd1ff, 0xffd23b, 0x7cff6b].map((c, i) => mesh(g, unitBall, glow(c), -3 + i * 2, 4.5, -6.5, 0.3, 0.3, 0.3));
        for (let k = 0; k < 4; k++) P(-2.4 + k * 1.6, -4.8, { pose: "dance", lift: 0.55, h: 0, color: 0x1f2937 });
        for (let k = 0; k < 26; k++) P(rnd(-6, 6), rnd(-2, 5), { pose: k % 3 ? "dance" : "wave", h: Math.PI });
        ev.update = (t) => lights.forEach((l, i) => l.scale.setScalar(0.22 + Math.max(0, Math.sin(t * 6 + i * 1.6)) * 0.3));
        break;
      }
      case "fire": {
        // горит здание за тротуаром; пожарная машина у обочины
        const nx = -dz;
        const nz = dx;
        const bx = nx * 6.5;
        const bz = nz * 6.5;
        const flames: THREE.Mesh[] = [];
        const smoke: THREE.Mesh[] = [];
        for (let k = 0; k < 12; k++) flames.push(mesh(g, unitCone, glow(k % 2 ? 0xff7a1a : 0xffc21a), bx + rnd(-3, 3), rnd(3.5, 8), bz + rnd(-3, 3), 0.8, 2, 0.8));
        for (let k = 0; k < 14; k++) smoke.push(mesh(g, unitBall, lam(0x555a63), bx, 8 + k, bz, 1, 1, 1));
        smoke.forEach((s) => (s.castShadow = false));
        const tx = -nx * 1.2;
        const tz = -nz * 1.2;
        const truck = new THREE.Group();
        box(truck, 0xd32f2f, 0, 1.4, -0.8, 2.3, 2, 4.6);
        box(truck, 0xd32f2f, 0, 1.3, 2.4, 2.3, 1.8, 1.6);
        box(truck, 0xc9ced6, 0, 2.7, -0.8, 0.6, 0.25, 5);
        for (const x of [-1.1, 1.1]) for (const z of [-2.2, 2]) box(truck, 0x15171c, x, 0.5, z, 0.5, 1, 1);
        const beacon = mesh(truck, unitBox, glow(0x3b82f6), 0, 2.4, 2.4, 1.2, 0.25, 0.4);
        truck.position.set(tx, 0, tz);
        truck.rotation.y = along;
        g.add(truck);
        for (const s of [-2, 0, 2]) solid(tx + dx * s, tz + dz * s, 1.2);
        for (let k = 0; k < 4; k++) P(nx * 2 + dx * (k * 1.6 - 2.4), nz * 2 + dz * (k * 1.6 - 2.4), { pose: "work", color: 0xf59e0b, h: face(0, 0, nx, nz) });
        for (let k = 0; k < 10; k++) P(dx * rnd(5, 11), dz * rnd(5, 11), { h: face(dx * 8, dz * 8, bx, bz) });
        ev.update = (t) => {
          flames.forEach((f, i) => f.scale.set(0.6 + Math.sin(t * 9 + i) * 0.25, 1.6 + Math.sin(t * 13 + i * 2) * 0.8, 0.6));
          smoke.forEach((s, i) => {
            const k = (t * 0.12 + i / smoke.length) % 1;
            s.position.set(bx + k * 8 + Math.sin(i * 3) * 1.5, 7 + k * 18, bz + Math.cos(i * 5) * 1.5);
            s.scale.setScalar(0.6 + k * 2.2);
          });
          beacon.material = glow(Math.sin(t * 12) > 0 ? 0x3b82f6 : 0xef4444);
        };
        break;
      }
      case "accident": {
        car("car_sedan", dx * 1.5, dz * 1.5, along + 0.7);
        car("car_hatchback", -dx * 2.5 - dz * 0.4, -dz * 2.5 + dx * 0.4, along - 0.9);
        const police = car("car_police", -dx * 8, -dz * 8, along);
        const beacon = mesh(police, unitBox, glow(0x2563eb), 0, 2.2, 0, 1, 0.22, 0.35);
        solid(dx * 1.5, dz * 1.5, 1.5);
        solid(-dx * 2.5, -dz * 2.5, 1.5);
        solid(-dx * 8, -dz * 8, 1.5);
        P(-dz * 1.8, dx * 1.8, { pose: "work", color: 0x1e3a8a });
        P(dx * 3.5 - dz * 1.5, dz * 3.5 + dx * 1.5, { pose: "wave" });
        crowdRing(6, 3, 5, "stand", -dz * 1.5, dx * 1.5);
        const sparks: THREE.Mesh[] = [];
        for (let k = 0; k < 5; k++) sparks.push(mesh(g, unitBall, lam(0x9ca3af), 0, 1.5, 0, 0.4, 0.4, 0.4));
        ev.update = (t) => {
          beacon.material = glow(Math.sin(t * 12) > 0 ? 0x2563eb : 0xef4444);
          sparks.forEach((s, i) => {
            const k = (t * 0.4 + i / 5) % 1;
            s.position.set(dx * 1.5, 1.4 + k * 3, dz * 1.5);
            s.scale.setScalar(0.2 + k * 0.6);
          });
        };
        break;
      }
      case "roadworks": {
        for (let k = -4; k <= 4; k++) {
          const x = dx * k * 1.8 + dz * 1.2;
          const z = dz * k * 1.8 - dx * 1.2;
          mesh(g, unitCone, lam(0xf97316), x, 0.45, z, 0.3, 0.9, 0.3);
          box(g, 0xffffff, x, 0.45, z, 0.36, 0.14, 0.36);
          solid(x, z, 0.35);
        }
        const digger = new THREE.Group();
        box(digger, 0x23262d, 0, 0.4, 0, 2, 0.8, 3);
        box(digger, 0xf2b01e, 0, 1.4, -0.4, 1.8, 1.4, 1.8);
        const arm = box(digger, 0xf2b01e, 0, 2.1, 1.6, 0.35, 0.35, 3);
        const bucket = box(digger, 0x4b5563, 0, 1.2, 3.1, 1, 0.7, 0.7);
        digger.rotation.y = along;
        g.add(digger);
        solid(0, 0, 1.4);
        box(g, 0x6b4a2f, dx * 5, 0.2, dz * 5, 2, 0.5, 2, 0.6);
        for (let k = 0; k < 4; k++) P(dx * (3 + k) - dz * 0.6, dz * (3 + k) + dx * 0.6, { pose: "work", color: 0xfacc15 });
        ev.update = (t) => {
          const s = Math.sin(t * 1.8);
          arm.rotation.x = s * 0.25;
          arm.position.y = 2.1 - s * 0.35;
          bucket.position.y = 1.2 - s * 0.7;
        };
        break;
      }
      case "wedding": {
        for (const s of [-1.6, 1.6]) box(g, 0xffffff, s, 1.6, -3, 0.25, 3.2, 0.25);
        box(g, 0xffffff, 0, 3.25, -3, 3.5, 0.25, 0.25);
        for (let k = 0; k < 16; k++) mesh(g, unitBall, lam(k % 2 ? 0xf9a8d4 : 0xfecdd3), -1.7 + k * 0.23, 3.4, -3, 0.22, 0.22, 0.22);
        P(-0.5, -2.6, { color: 0xffffff, h: 0.6 });
        P(0.5, -2.6, { color: 0x111827, h: -0.6 });
        for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) P(-4 + k * 1.6 + (k > 2 ? 0.8 : 0), r * 1.6, { pose: r === 0 ? "wave" : "stand", h: Math.PI });
        const conf: THREE.Mesh[] = [];
        for (let k = 0; k < 40; k++) conf.push(mesh(g, unitBox, glow(pick([0xff6b9d, 0xffd93d, 0x6bcbff, 0xffffff])), rnd(-4, 4), rnd(0, 5), rnd(-4, 3), 0.14, 0.05, 0.14));
        ev.update = (t, dt) => conf.forEach((c, i) => {
          c.position.y -= dt * (0.8 + (i % 3) * 0.3);
          c.rotation.y = t * 3 + i;
          if (c.position.y < 0) c.position.y = 5;
        });
        break;
      }
      case "rally": {
        box(g, 0x8b5e34, 0, 0.5, -5, 3, 1, 2);
        P(0, -5, { pose: "wave", lift: 1, h: 0, sign: 0xffffff, color: 0xef4444 });
        for (let k = 0; k < 30; k++) P(rnd(-6, 6), rnd(-2.5, 5), { pose: k % 2 ? "wave" : "stand", h: Math.PI, sign: k % 3 === 0 ? pick([0xfef08a, 0xffffff, 0x93c5fd, 0xfca5a5]) : undefined });
        for (const s of [-8, 8]) P(s, 1, { color: 0x1e3a8a, h: s > 0 ? -1.5 : 1.5 });
        break;
      }
      case "marathon": {
        for (const s of [-12, 12]) {
          for (const z of [-2.5, 2.5]) box(g, 0xd1d5db, s, 1.8, z, 0.2, 3.6, 0.2);
          box(g, s < 0 ? 0xef4444 : 0x2563eb, s, 3.7, 0, 0.3, 0.7, 5.4);
        }
        for (let k = 0; k < 16; k++) {
          const z = rnd(-1.8, 1.8);
          const p = [{ x: ev.x - 16, z: ev.z + z }, { x: ev.x + 16, z: ev.z + z }];
          P(rnd(-15, 15), z, { pose: "run", path: p, color: pick(CLOTHES) });
        }
        for (let k = 0; k < 12; k++) P(rnd(-12, 12), k % 2 ? -3.4 : 3.4, { pose: "wave", h: k % 2 ? 0 : Math.PI });
        break;
      }
      case "filming": {
        for (const [x, z] of [[-4, 2], [4, 2], [0, 5]]) {
          box(g, 0x222222, x, 0.8, z, 0.15, 1.6, 0.15);
          box(g, 0x111111, x, 1.8, z, 0.7, 0.55, 1, face(x, z));
          P(x, z + 0.9, { h: Math.PI, color: 0x374151, pose: "work" });
        }
        for (const x of [-5.5, 5.5]) {
          box(g, 0x555b66, x, 1.8, -2, 0.15, 3.6, 0.15);
          mesh(g, unitBox, glow(0xfff6c8), x, 3.7, -2, 1.2, 0.8, 0.3, x > 0 ? -0.6 : 0.6);
        }
        P(-0.7, -1, { pose: "dance", color: 0xef4444 });
        P(0.7, -1, { pose: "wave", color: 0x3b82f6 });
        car("car_police", 0, -5, 1.57);
        for (let k = 0; k < 8; k++) P(rnd(-9, 9), rnd(7, 9), { h: Math.PI });
        break;
      }
      case "icecream": {
        const van = car("van", 0, -1, 1.57);
        mesh(van, unitCone, lam(0xd9a066), 0, 3.6, 0, 0.5, 1.2, 0.5).rotation.x = Math.PI;
        mesh(van, unitBall, lam(0xf9a8d4), 0, 4.5, 0, 0.6, 0.6, 0.6);
        solid(0, -1, 1.8);
        for (let k = 0; k < 8; k++) P(0.3 * (k % 2), 1.2 + k * 0.9, { h: Math.PI, scale: k % 3 === 0 ? 0.65 : 1 });
        P(3, 2, { pose: "run", path: [{ x: ev.x + 4, z: ev.z + 2 }, { x: ev.x + 4, z: ev.z + 6 }], scale: 0.65 });
        break;
      }
      case "camp": {
        for (const [x, z, c] of [[-4, -3, 0xef7d32], [4, -2, 0x2f9e8f], [1, -6, 0x7c5cc4]]) mesh(g, unitCone, lam(c), x, 1.1, z, 1.8, 2.2, 1.8);
        for (let k = 0; k < 5; k++) box(g, 0x6b4a2f, Math.cos(k * 1.26) * 0.4, 0.15, Math.sin(k * 1.26) * 0.4, 0.9, 0.2, 0.2, -k * 1.26);
        const fire = mesh(g, unitCone, glow(0xff9a1f), 0, 0.7, 0, 0.4, 1, 0.4);
        for (let k = 0; k < 7; k++) {
          const a = k * 0.9;
          P(Math.cos(a) * 2.4, Math.sin(a) * 2.4, { pose: "sit", h: face(Math.cos(a), Math.sin(a)) });
        }
        ev.update = (t) => fire.scale.set(0.35 + Math.sin(t * 11) * 0.1, 1 + Math.sin(t * 7) * 0.35, 0.35);
        break;
      }
      case "parade": {
        const floats: THREE.Group[] = [];
        [0xec4899, 0x22c55e, 0x8b5cf6].forEach((c, i) => {
          const f = new THREE.Group();
          box(f, c, 0, 0.7, 0, 3, 0.9, 2);
          mesh(f, unitBall, lam(pick(CLOTHES)), 0, 2.4, 0, 1, 1.3, 1);
          mesh(f, unitCone, lam(0xfacc15), 0, 4.2, 0, 0.7, 1.2, 0.7);
          f.position.set((i - 1) * 4.6, 0, -2);
          g.add(f);
          floats.push(f);
        });
        for (let k = 0; k < 24; k++) P(-8 + (k % 8) * 2.2, 1 + Math.floor(k / 8) * 1.6, { pose: "dance", color: pick(CLOTHES) });
        ev.update = (t) => floats.forEach((f, i) => (f.position.y = Math.abs(Math.sin(t * 2 + i)) * 0.35));
        break;
      }
      case "dogshow":
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * 6.28;
          P(Math.cos(a) * 4.5, Math.sin(a) * 4.5, { pose: "walk", dog: true, speed: 1.2, loop: true, path: Array.from({ length: 12 }, (_, i) => ({ x: ev.x + Math.cos((i / 12) * 6.28) * 4.5, z: ev.z + Math.sin((i / 12) * 6.28) * 4.5 })), seg: (k + 1) % 12 });
        }
        box(g, 0xfacc15, 0, 0.3, 0, 1.6, 0.6, 1.6);
        P(0, 0, { pose: "wave", lift: 0.6, color: 0xef4444 });
        break;
      case "flashmob":
        for (let r = 0; r < 4; r++)
          for (let k = 0; k < 6; k++) P(-5 + k * 2, -3 + r * 2, { pose: "dance", color: (r + k) % 2 ? 0xfacc15 : 0x111827, phase: 0 });
        box(g, 0x111318, -7.4, 0.8, 0, 1.2, 1.6, 1.2);
        break;
      case "fishing":
        for (let k = 0; k < 6; k++) {
          P(-7 + k * 2.8, 4, { pose: "sit", h: 0 });
          box(g, 0x6b4a2f, -7 + k * 2.8, 1.5, 6, 0.08, 0.08, 3.4).rotation.x = -0.45;
          box(g, 0x60a5fa, -6 + k * 2.8, 0.3, 4, 0.6, 0.5, 0.6);
        }
        break;
      case "yoga":
        for (let r = 0; r < 3; r++)
          for (let k = 0; k < 4; k++) {
            box(g, [0x8b5cf6, 0x10b981, 0x3b82f6][r], -3.6 + k * 2.4, 0.04, r * 2.4 - 2, 1, 0.06, 1.8);
            P(-3.6 + k * 2.4, r * 2.4 - 2, { pose: "work", h: Math.PI });
          }
        P(0, -5, { pose: "dance", h: 0, color: 0xec4899 });
        break;
      case "magician": {
        P(0, 0, { pose: "wave", lift: 1.6, color: 0x111827, h: 0 });
        box(g, 0x111827, 0, 3.9, 0, 0.6, 0.7, 0.6);
        const cards: THREE.Mesh[] = [];
        for (let k = 0; k < 10; k++) cards.push(box(g, k % 2 ? 0xffffff : 0xef4444, 0, 2, 0, 0.35, 0.5, 0.04));
        crowdRing(18, 3, 6, "stand");
        ev.update = (t) => cards.forEach((c, i) => {
          c.position.set(Math.cos(t * 2 + i * 0.63) * 2, 2.4 + Math.sin(t * 3 + i) * 0.6, Math.sin(t * 2 + i * 0.63) * 2);
          c.rotation.y = t * 4 + i;
        });
        break;
      }
      case "skaters": {
        for (const s of [-6, 6]) box(g, 0x64748b, s, 0.6, 0, 1.6, 1.2, 5);
        for (let k = 0; k < 5; k++) P(-5 + k, -2 + k, { pose: "run", lift: 0.2, path: [{ x: ev.x - 4.5, z: ev.z - 3 + k * 1.5 }, { x: ev.x + 4.5, z: ev.z - 2 + k }], speed: rnd(3, 5) });
        crowdRing(8, 5, 7, "stand", 0, 0, 0.6, 2.6);
        break;
      }
      case "premiere": {
        box(g, 0xb91c1c, 0, 0.04, 0, 2.6, 0.06, 12);
        const flashes: THREE.Mesh[] = [];
        for (const s of [-2.6, 2.6]) for (let k = -2; k <= 2; k++) {
          P(s, k * 2.2, { h: face(s, 0), pose: "wave" });
          flashes.push(mesh(g, unitBall, glow(0xffffff), s * 0.85, 1.7, k * 2.2 + 0.5, 0.15, 0.15, 0.15));
        }
        P(0, 0, { pose: "walk", color: 0xfacc15, path: [{ x: ev.x, z: ev.z - 5 }, { x: ev.x, z: ev.z + 5 }], speed: 0.8 });
        ev.update = (t) => flashes.forEach((m, i) => m.scale.setScalar(Math.sin(t * 9 + i * 7.3) > 0.93 ? 0.6 : 0.08));
        break;
      }
      case "pillows": {
        const pillows: THREE.Mesh[] = [];
        for (let k = 0; k < 18; k++) {
          P(rnd(-4, 4), rnd(-4, 4), { pose: "dance" });
          pillows.push(box(g, 0xffffff, rnd(-4, 4), 2, rnd(-4, 4), 0.6, 0.25, 0.45));
        }
        ev.update = (t) => pillows.forEach((m, i) => {
          m.position.y = 1.8 + Math.abs(Math.sin(t * 3 + i)) * 1.4;
          m.rotation.z = t * 3 + i;
        });
        break;
      }
      case "robbery": {
        const police = car("car_police", dx * 5, dz * 5, along + 0.5);
        const police2 = car("car_police", -dx * 5, -dz * 5, along - 0.5);
        const beacons = [police, police2].map((p) => mesh(p, unitBox, glow(0x2563eb), 0, 2.2, 0, 1, 0.22, 0.35));
        solid(dx * 5, dz * 5, 1.5);
        solid(-dx * 5, -dz * 5, 1.5);
        P(0, 0, { pose: "wave", color: 0x111827 });
        for (const s of [-2.5, 2.5]) P(dx * s, dz * s, { pose: "work", color: 0x1e3a8a, h: face(dx * s, dz * s) });
        box(g, 0x22c55e, 0.6, 0.35, 0.3, 0.6, 0.6, 0.6);
        ev.update = (t) => beacons.forEach((b, i) => (b.material = glow(Math.sin(t * 12 + i * 3) > 0 ? 0x2563eb : 0xef4444)));
        break;
      }
      case "carmeet": {
        const names = ["car_sedan", "compact", "car_taxi", "car_hatchback", "car_stationwagon"];
        names.forEach((n, i) => {
          const a = -1.2 + i * 0.6;
          car(n, Math.sin(a) * 7, -Math.cos(a) * 7 + 3, -a);
          solid(Math.sin(a) * 7, -Math.cos(a) * 7 + 3, 1.5);
        });
        crowdRing(14, 1, 4, "stand", 0, 2);
        break;
      }
    }
  }

  private destroy(ev: CityEvent) {
    this.group.remove(ev.group);
    this.crowd.remove(ev.people);
    ev.obstacles.forEach((o) => this.city.world.remove(o));
  }

  nearest(x: number, z: number, r: number) {
    return this.events.find((e) => Math.hypot(e.x - x, e.z - z) < r) ?? null;
  }

  update(dt: number, time: number, focus: THREE.Vector3, player: V2, clear: boolean, onNew: (e: CityEvent) => void) {
    for (const e of [...this.events]) {
      e.ttl -= dt;
      e.group.visible = Math.hypot(e.x - focus.x, e.z - focus.z) < 110;
      if (e.group.visible) e.update?.(time, dt);
      if (e.ttl <= 0 && Math.hypot(e.x - player.x, e.z - player.z) > 70) {
        this.events = this.events.filter((q) => q !== e);
        this.destroy(e);
      }
    }
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 9;
      if (this.events.length < 18) {
        const ev = this.spawn(player);
        if (ev) onNew(ev);
      }
    }
    for (const c of this.cyclists) {
      const to = c.pts[c.seg];
      const dx = to.x - c.rider.x;
      const dz = to.z - c.rider.z;
      const d = Math.hypot(dx, dz);
      if (d <= c.v * dt + 0.05) {
        if (c.seg + c.dir < 0 || c.seg + c.dir >= c.pts.length) c.dir = -c.dir as 1 | -1;
        c.seg += c.dir;
      } else {
        c.rider.x += (dx / d) * c.v * dt;
        c.rider.z += (dz / d) * c.v * dt;
        c.rider.h = Math.atan2(dx, dz);
      }
      c.g.position.set(c.rider.x, height(c.rider.x, c.rider.z) + 0.14, c.rider.z);
      c.g.rotation.y = c.rider.h;
    }
    this.balloons.forEach((b, i) => {
      b.visible = clear;
      b.position.x += dt * (1.2 + i * 0.3);
      if (b.position.x > 260) b.position.x = -300;
      b.position.y = 42 + Math.sin(time * 0.4 + i) * 2;
    });
    this.birds.forEach((f, i) => {
      f.visible = clear;
      const a = time * (0.07 + i * 0.01) + i * 1.9;
      const cx = [-160, -30, 60, 150][i];
      const cz = [40, -34, 110, -110][i];
      f.position.set(cx + Math.cos(a) * 45, 16 + Math.sin(time * 0.7 + i) * 2 + height(cx, cz), cz + Math.sin(a) * 32);
      f.rotation.y = Math.atan2(-Math.cos(a) * 32, -Math.sin(a) * 45);
      f.children.forEach((bird, k) => {
        bird.children[0].rotation.x = Math.sin(time * 8 + k) * 0.6;
        bird.children[1].rotation.x = -Math.sin(time * 8 + k) * 0.6;
      });
    });
  }
}
