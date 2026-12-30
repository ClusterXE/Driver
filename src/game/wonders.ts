// Неожиданные события прямо перед капотом: тарелка с коровой, гигантская утка, пингвины и прочие.
import * as THREE from "three";
import { buildCar, cityMaterial } from "./assets";
import { person, type Crowd, type Person } from "./crowd";
import { EDGES, RAIL_X, RIVER, height, pointOn } from "./map";
import { project } from "./nav";
import type { ReactKey } from "./dialogue";

export type WonderId = Extract<ReactKey, "ufo" | "duck" | "penguins" | "moneytruck" | "marching" | "meteor" | "chickens" | "balloonman">;

export const WONDER_TEXT: Record<WonderId, string> = {
  ufo: "🛸 Тарелка похищает корову прямо над дорогой!",
  duck: "🦆 По улице катится гигантская резиновая утка!",
  penguins: "🐧 Пингвины переходят дорогу!",
  moneytruck: "💸 Инкассаторы рассыпали деньги — подбирайте!",
  marching: "🎺 Оркестр марширует через перекрёсток!",
  meteor: "☄️ Метеорит! Осколки можно сдать в музей!",
  chickens: "🐔 Куриный побег!",
  balloonman: "🎈 Продавца шаров уносит в небо!",
};

export interface WonderEvents {
  cash: (sum: number) => void;
  bump: () => void;
  boom: (x: number, z: number) => void;
}

interface Actor {
  g: THREE.Object3D;
  x: number;
  z: number;
  /** мешает проезду */
  solid: number;
  /** можно подобрать */
  value?: number;
}
interface Wonder {
  id: WonderId;
  ttl: number;
  age: number;
  x: number;
  z: number;
  group: THREE.Group;
  actors: Actor[];
  people: Person[];
  update: (age: number, dt: number) => void;
}

const mats = new Map<number, THREE.MeshLambertMaterial>();
const lam = (c: number) => mats.get(c) ?? mats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c)!;
const unit = new THREE.BoxGeometry(1, 1, 1);
const ball = new THREE.IcosahedronGeometry(1, 2);
const box = (g: THREE.Object3D, c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
  const m = new THREE.Mesh(unit, lam(c));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  g.add(m);
  return m;
};
const orb = (g: THREE.Object3D, c: number, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) => {
  const m = new THREE.Mesh(ball, lam(c));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  g.add(m);
  return m;
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Wonders {
  list: Wonder[] = [];
  private group = new THREE.Group();
  private next = 35;
  private last: WonderId | null = null;
  private carMat = cityMaterial();
  private crowd: Crowd;
  private hitCd = 0;

  constructor(scene: THREE.Scene, crowd: Crowd) {
    this.crowd = crowd;
    scene.add(this.group);
  }

  blockers() {
    return this.list.flatMap((w) => w.actors.filter((a) => a.solid > 0 && Math.hypot(a.x - w.x, a.z - w.z) < 6));
  }

  clear() {
    for (const w of [...this.list]) this.destroy(w);
    this.next = 35;
  }

  private destroy(w: Wonder) {
    this.group.remove(w.group);
    this.crowd.remove(w.people);
    this.list.splice(this.list.indexOf(w), 1);
  }

  /** точка на дороге в dist метрах перед машиной */
  private ahead(player: { x: number; z: number; h: number }, dist: number) {
    const pr = project(player);
    const e = EDGES[pr.edge];
    if (e.kind !== "street" && e.kind !== "road") return null;
    const dir = Math.sin(player.h) * pr.dx + Math.cos(player.h) * pr.dz >= 0 ? 1 : -1;
    const s = pr.s + dir * dist;
    if (s < 6 || s > e.len - 6) return null;
    const p = pointOn(e, s);
    if (Math.abs(p.x - RAIL_X) < 14 || (p.z > RIVER.z0 - 6 && p.z < RIVER.z1 + 6)) return null;
    return { x: p.x, z: p.z, dx: p.dx * dir, dz: p.dz * dir };
  }

  spawn(player: { x: number; z: number; h: number }, id?: WonderId): WonderId | null {
    const at = this.ahead(player, 34) ?? this.ahead(player, 24);
    if (!at) return null;
    const ids = (Object.keys(WONDER_TEXT) as WonderId[]).filter((k) => k !== this.last);
    const kind = id ?? ids[Math.floor(Math.random() * ids.length)];
    this.last = kind;
    const group = new THREE.Group();
    const w: Wonder = { id: kind, ttl: 16, age: 0, x: at.x, z: at.z, group, actors: [], people: [], update: () => {} };
    const y = height(at.x, at.z);
    /** точка поперёк дороги: o — вбок, a — вдоль */
    const q = (o: number, a = 0) => ({ x: at.x - at.dz * o + at.dx * a, z: at.z + at.dx * o + at.dz * a });
    const actor = (g: THREE.Object3D, p: { x: number; z: number }, solid = 1, value?: number) => {
      g.position.set(p.x, height(p.x, p.z), p.z);
      group.add(g);
      const a: Actor = { g, x: p.x, z: p.z, solid, value };
      w.actors.push(a);
      return a;
    };
    const move = (a: Actor, p: { x: number; z: number }, hop = 0) => {
      a.x = p.x;
      a.z = p.z;
      a.g.position.set(p.x, height(p.x, p.z) + hop, p.z);
    };
    const facing = Math.atan2(-at.dz, at.dx); // смотрит поперёк дороги

    if (kind === "ufo") {
      const ufo = new THREE.Group();
      orb(ufo, 0x9ca3af, 0, 0, 0, 4, 1, 4);
      orb(ufo, 0x67e8f9, 0, 0.9, 0, 1.7);
      for (let k = 0; k < 8; k++) orb(ufo, k % 2 ? 0x4ade80 : 0xf472b6, Math.cos(k * 0.785) * 3.4, -0.4, Math.sin(k * 0.785) * 3.4, 0.3);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(3, 12, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xa7f3d0, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.y = -6;
      ufo.add(beam);
      const cow = new THREE.Group();
      box(cow, 0xf8fafc, 0, 0, 0, 0.9, 0.9, 1.8);
      box(cow, 0x1f2937, 0, 0.2, -0.3, 0.92, 0.5, 0.6);
      box(cow, 0xf8fafc, 0, 0.45, 1.1, 0.6, 0.6, 0.6);
      for (const x of [-0.3, 0.3]) for (const z of [-0.6, 0.6]) box(cow, 0x1f2937, x, -0.65, z, 0.2, 0.55, 0.2);
      group.add(ufo, cow);
      w.update = (t) => {
        const out = Math.max(0, t - 10);
        ufo.position.set(at.x + out * out * 3, y + 13 + out * out * 4, at.z);
        ufo.rotation.y = t * 2;
        beam.visible = t < 10;
        cow.visible = t < 9.5;
        cow.position.set(at.x, y + 1.2 + Math.min(t, 9.5) * 1.1, at.z);
        cow.rotation.set(Math.sin(t) * 0.4, t, Math.cos(t * 1.3) * 0.4);
      };
    } else if (kind === "duck") {
      const duck = new THREE.Group();
      orb(duck, 0xfacc15, 0, 2.2, 0, 2.2, 2, 2.8);
      orb(duck, 0xfacc15, 0, 5, 1.6, 1.4);
      box(duck, 0xf97316, 0, 4.8, 3.1, 1.2, 0.45, 1);
      for (const x of [-0.8, 0.8]) orb(duck, 0x111827, x, 5.45, 2.65, 0.2);
      duck.rotation.y = facing;
      const a = actor(duck, q(-11), 1);
      w.update = (t) => {
        move(a, q(-11 + t * 1.5), Math.abs(Math.sin(t * 3)) * 0.7);
        duck.rotation.z = Math.sin(t * 3) * 0.12;
      };
    } else if (kind === "penguins" || kind === "chickens") {
      const n = kind === "penguins" ? 9 : 16;
      for (let i = 0; i < n; i++) {
        const g = new THREE.Group();
        if (kind === "penguins") {
          orb(g, 0x1f2937, 0, 0.7, 0, 0.42, 0.62, 0.4);
          orb(g, 0xf8fafc, 0, 0.66, 0.16, 0.3, 0.48, 0.3);
          orb(g, 0x1f2937, 0, 1.4, 0, 0.27);
          box(g, 0xf97316, 0, 1.36, 0.32, 0.12, 0.09, 0.24);
          for (const x of [-0.18, 0.18]) box(g, 0xf97316, x, 0.08, 0.12, 0.2, 0.1, 0.38);
        } else {
          orb(g, i % 3 ? 0xf8fafc : 0xb45309, 0, 0.45, 0, 0.3, 0.28, 0.38);
          orb(g, 0xf8fafc, 0, 0.82, 0.28, 0.18);
          box(g, 0xef4444, 0, 1.02, 0.28, 0.06, 0.14, 0.18);
          box(g, 0xf59e0b, 0, 0.8, 0.49, 0.08, 0.07, 0.14);
        }
        g.rotation.y = facing;
        actor(g, q(-9 - i * 1.1, (i % 3) - 1), 1);
      }
      w.update = (t) =>
        w.actors.forEach((a, i) => {
          const chick = kind === "chickens";
          move(a, q(-9 - i * 1.1 + t * (chick ? 2.6 : 1.5), (i % 3) - 1 + (chick ? Math.sin(t * 5 + i * 2) * 1.4 : 0)), chick ? Math.abs(Math.sin(t * 9 + i)) * 0.5 : 0);
          a.g.rotation.z = Math.sin(t * 8 + i) * 0.18;
        });
    } else if (kind === "moneytruck") {
      const truck = buildCar("van", this.carMat).group;
      truck.rotation.set(0, Math.atan2(at.dx, at.dz) + 0.5, 0);
      actor(truck, q(-4.2, 8), 0);
      for (let i = 0; i < 18; i++) {
        const g = new THREE.Group();
        box(g, 0x22c55e, 0, 0, 0, 0.9, 0.12, 0.5);
        box(g, 0xfef9c3, 0, 0.07, 0, 0.25, 0.02, 0.5);
        actor(g, q(rnd(-3.8, 3.8), rnd(-9, 9)), 0, 50);
      }
      w.ttl = 22;
      w.update = (t) =>
        w.actors.forEach((a, i) => {
          if (!a.value) return;
          a.g.position.y = height(a.x, a.z) + 0.7 + Math.sin(t * 3 + i) * 0.3;
          a.g.rotation.set(Math.sin(t * 2 + i) * 0.4, t + i, 0);
        });
    } else if (kind === "marching") {
      for (let i = 0; i < 15; i++) {
        const p = q(-10 - Math.floor(i / 3) * 1.6, ((i % 3) - 1) * 1.6);
        const person_ = person(p.x, p.z, { pose: "walk", free: true, color: i % 2 ? 0xdc2626 : 0xf8fafc, speed: 1.7, path: [p, q(12, ((i % 3) - 1) * 1.6)], seg: 1, once: true });
        w.people.push(person_);
        this.crowd.add(person_);
        const g = new THREE.Group();
        if (i % 3 === 1) orb(g, 0xf8fafc, 0, 1.2, 0.4, 0.5, 0.5, 0.25);
        else box(g, 0xfacc15, 0, 1.45, 0.45, 0.2, 0.2, 0.75);
        const a = actor(g, p, 1);
        w.actors[w.actors.length - 1] = a;
      }
      w.ttl = 17;
      w.update = () =>
        w.people.forEach((p, i) => {
          const a = w.actors[i];
          a.x = p.x;
          a.z = p.z;
          a.g.position.set(p.x, height(p.x, p.z), p.z);
          a.g.rotation.y = facing;
        });
    } else if (kind === "meteor") {
      const rock = new THREE.Group();
      orb(rock, 0x7c2d12, 0, 0, 0, 1.6);
      for (let i = 1; i < 6; i++) orb(rock, i % 2 ? 0xfb923c : 0xfacc15, i * 0.9, i * 1.5, 0, 1.4 - i * 0.2);
      group.add(rock);
      const hit = q(9, 4);
      let landed = false;
      w.ttl = 20;
      w.update = (t) => {
        if (t < 2.2) rock.position.set(hit.x + (2.2 - t) * 14, height(hit.x, hit.z) + (2.2 - t) * 22, hit.z);
        else if (!landed) {
          landed = true;
          group.remove(rock);
          this.events?.boom(hit.x, hit.z);
          for (let i = 0; i < 7; i++) {
            const g = new THREE.Group();
            const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshBasicMaterial({ color: 0xfb923c }));
            m.position.y = 0.8;
            g.add(m);
            actor(g, q(rnd(-3.5, 3.5), rnd(-4, 10)), 0, 120);
          }
        } else w.actors.forEach((a) => (a.g.rotation.y = t * 3));
      };
    } else {
      const g = new THREE.Group();
      box(g, 0x3b82f6, 0, 0.8, 0, 0.6, 0.9, 0.35);
      orb(g, 0xe0b08a, 0, 1.55, 0, 0.27);
      for (const x of [-0.18, 0.18]) box(g, 0x1f2937, x, 0.1, 0, 0.2, 0.6, 0.22);
      for (let i = 0; i < 14; i++) {
        const p: [number, number, number] = [rnd(-1.3, 1.3), rnd(3, 4.8), rnd(-1.3, 1.3)];
        orb(g, [0xef4444, 0xfacc15, 0x22c55e, 0xec4899, 0x8b5cf6][i % 5], ...p, 0.5, 0.62, 0.5);
        box(g, 0xe5e7eb, p[0] / 2, (p[1] + 1.3) / 2, p[2] / 2, 0.03, p[1] - 1.3, 0.03);
      }
      actor(g, q(5), 0);
      w.update = (t) => {
        g.position.set(q(5 - t * 0.7).x, y + 0.4 + t * t * 0.09, q(5 - t * 0.7).z);
        g.rotation.z = Math.sin(t * 2) * 0.2;
      };
    }
    this.group.add(group);
    this.list.push(w);
    return kind;
  }

  private events: WonderEvents | null = null;

  update(dt: number, player: { x: number; z: number; h: number; speed: number }, allowed: boolean, events: WonderEvents): WonderId | null {
    this.events = events;
    this.hitCd = Math.max(0, this.hitCd - dt);
    for (const w of [...this.list]) {
      w.age += dt;
      w.update(w.age, dt);
      for (const a of [...w.actors]) {
        const d = Math.hypot(a.x - player.x, a.z - player.z);
        if (a.value && d < 2.8) {
          events.cash(a.value);
          w.group.remove(a.g);
          w.actors.splice(w.actors.indexOf(a), 1);
        } else if (a.solid && d < 1.9 && Math.abs(player.speed) > 3 && !this.hitCd) {
          this.hitCd = 3;
          events.bump();
        }
      }
      if (w.age > w.ttl) this.destroy(w);
    }
    if (!allowed) return null;
    this.next -= dt;
    if (this.next <= 0 && Math.abs(player.speed) > 3 && !this.list.length) {
      const id = this.spawn(player);
      this.next = id ? rnd(40, 75) : 3;
      return id;
    }
    return null;
  }
}
