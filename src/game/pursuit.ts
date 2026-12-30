// Преследователи: полиция и мафия едут по следу игрока (поэтому не застревают в домах).
import * as THREE from "three";
import { buildCar, cityMaterial } from "./assets";
import { height } from "./map";

export type ChaserKind = "police" | "mafia" | "rival";

interface Point {
  x: number;
  z: number;
  d: number;
}

export interface Chaser {
  kind: ChaserKind;
  g: THREE.Group;
  beacon: THREE.Mesh;
  d: number;
  speed: number;
  hp: number;
  side: number;
  dead: number;
  fire: number;
  x: number;
  z: number;
}

export interface PursuitEvents {
  /** пуля преследователя попала в такси */
  hit: () => void;
  shot: () => void;
  down: (left: number, x: number, z: number) => void;
}

export class Pursuit {
  list: Chaser[] = [];
  private trail: Point[] = [];
  private group = new THREE.Group();
  private mat = cityMaterial();
  private tracers: { m: THREE.Mesh; life: number }[] = [];
  private tracerNext = 0;
  private returnFire = 0;
  private blue = new THREE.MeshBasicMaterial({ color: 0x2563eb });
  private red = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  private dark = new THREE.MeshBasicMaterial({ color: 0x111827 });

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xfff3a0 : 0xffb347 }));
      m.visible = false;
      this.group.add(m);
      this.tracers.push({ m, life: 0 });
    }
  }

  get alive() {
    return this.list.filter((c) => !c.dead).length;
  }

  private get head() {
    return this.trail[this.trail.length - 1]?.d ?? 0;
  }

  /** расстояние по следу до ближайшего живого преследователя */
  get gap() {
    let g = Infinity;
    for (const c of this.list) if (!c.dead) g = Math.min(g, this.head - c.d);
    return g;
  }

  record(x: number, z: number) {
    const last = this.trail[this.trail.length - 1];
    if (!last) return void this.trail.push({ x, z, d: 0 });
    const step = Math.hypot(x - last.x, z - last.z);
    if (step < 1.5) return;
    // резкий перенос машины — старый след больше не годится
    if (step > 20) return void (this.trail = [{ x, z, d: 0 }]);
    this.trail.push({ x, z, d: last.d + step });
    if (this.trail.length > 260) this.trail.shift();
  }

  private at(d: number) {
    const t = this.trail;
    let i = t.length - 1;
    while (i > 0 && t[i - 1].d > d) i--;
    const b = t[i];
    const a = t[Math.max(0, i - 1)];
    const k = Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d || 1)));
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, h: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  spawn(kind: ChaserKind, count: number, player: { x: number; z: number; h: number }, back = 34) {
    // если следа ещё мало — достраиваем прямой отрезок позади машины
    const need = back + count * 9;
    if (!this.trail.length || this.head - this.trail[0].d < need) {
      this.trail = [];
      for (let s = need + 4; s >= 0; s -= 2) this.trail.push({ x: player.x - Math.sin(player.h) * s, z: player.z - Math.cos(player.h) * s, d: need + 4 - s });
    }
    for (let k = 0; k < count; k++) {
      const g = new THREE.Group();
      const car = buildCar(kind === "police" ? "car_police" : kind === "rival" ? "compact" : "car_sedan", this.mat);
      g.add(car.group);
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.4), kind === "police" ? this.blue : kind === "mafia" ? this.dark : this.red);
      beacon.position.set(0, 2.35, 0);
      g.add(beacon);
      g.visible = kind !== "rival";
      this.group.add(g);
      this.list.push({ kind, g, beacon, d: this.head - back - k * 9, speed: 10, hp: 4, side: (k % 2 ? 1 : -1) * (k ? 1.2 : 0), dead: 0, fire: 1 + Math.random(), x: 0, z: 0 });
    }
    this.update(0, 0, player, 0, null);
  }

  clear() {
    for (const c of this.list) this.group.remove(c.g);
    this.list = [];
    this.tracers.forEach((t) => (t.m.visible = false));
  }

  private tracer(x0: number, z0: number, x1: number, z1: number) {
    const t = this.tracers[this.tracerNext++ % this.tracers.length];
    const a = new THREE.Vector3(x0, height(x0, z0) + 1.6, z0);
    const b = new THREE.Vector3(x1, height(x1, z1) + 1.3, z1);
    t.m.position.copy(a).lerp(b, 0.5);
    t.m.scale.z = a.distanceTo(b) * 0.7;
    t.m.lookAt(b);
    t.m.visible = true;
    t.life = 0.09;
  }

  /** убегающий держится впереди игрока на пути к цели */
  private flee(c: Chaser, dt: number, time: number, route: { x: number; z: number }[] | undefined) {
    if (!route || route.length < 2) return;
    let left = 17 + Math.sin(time * 1.3) * 4;
    let i = 1;
    let len = Math.hypot(route[1].x - route[0].x, route[1].z - route[0].z);
    while (left > len && i < route.length - 1) {
      left -= len;
      i++;
      len = Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
    }
    const a = route[i - 1];
    const b = route[i];
    const k = Math.min(1, left / (len || 1));
    const tx = a.x + (b.x - a.x) * k;
    const tz = a.z + (b.z - a.z) * k;
    const first = !c.g.visible;
    const ease = first ? 1 : Math.min(1, dt * 2.5);
    c.x += (tx - c.x) * ease;
    c.z += (tz - c.z) * ease;
    c.g.visible = true;
    c.g.position.set(c.x, height(c.x, c.z) + 0.02, c.z);
    if (Math.hypot(b.x - a.x, b.z - a.z) > 0.2) {
      const h = Math.atan2(b.x - a.x, b.z - a.z);
      c.g.rotation.y += Math.atan2(Math.sin(h - c.g.rotation.y), Math.cos(h - c.g.rotation.y)) * (first ? 1 : Math.min(1, dt * 8));
    }
    c.beacon.material = Math.sin(time * 10) > 0 ? this.red : this.dark;
  }

  update(dt: number, time: number, player: { x: number; z: number; h: number }, topSpeed: number, shootout: PursuitEvents | null, route?: { x: number; z: number }[]) {
    for (const t of this.tracers) if (t.m.visible && (t.life -= dt) <= 0) t.m.visible = false;
    for (const c of [...this.list]) {
      if (c.dead) {
        c.dead += dt;
        c.g.rotation.y += dt * Math.max(0, 6 - c.dead * 4);
        if (c.dead > 4) {
          this.group.remove(c.g);
          this.list.splice(this.list.indexOf(c), 1);
        }
        continue;
      }
      if (c.kind === "rival") {
        this.flee(c, dt, time, route);
        continue;
      }
      const slot = this.list.indexOf(c);
      const want = this.head - 4.5 - slot * 5.5;
      const gap = want - c.d;
      // сильно отставшие понемногу поднажимают
      const v = Math.max(0, Math.min(topSpeed + (gap > 45 ? 3 : 0), gap * 1.6));
      c.speed += Math.max(-25 * dt, Math.min(9 * dt, v - c.speed));
      c.d = Math.min(c.d + c.speed * dt, Math.max(c.d, want));
      const p = this.at(c.d);
      c.x = p.x + Math.cos(p.h) * c.side;
      c.z = p.z - Math.sin(p.h) * c.side;
      c.g.position.set(c.x, height(c.x, c.z) + 0.02, c.z);
      c.g.rotation.y = p.h;
      if (c.kind === "police") c.beacon.material = Math.sin(time * 14 + slot) > 0 ? this.blue : this.red;
      if (shootout && c.kind === "mafia") {
        const dist = Math.hypot(c.x - player.x, c.z - player.z);
        if ((c.fire -= dt) <= 0 && dist < 42) {
          c.fire = 0.9 + Math.random() * 0.9;
          const hit = Math.random() < 0.3;
          this.tracer(c.x, c.z, player.x + (hit ? 0 : (Math.random() - 0.5) * 7), player.z + (hit ? 0 : (Math.random() - 0.5) * 7));
          shootout.shot();
          if (hit) shootout.hit();
        }
      }
    }
    // пассажир отстреливается
    if (!shootout || (this.returnFire -= dt) > 0) return;
    const near = this.list
      .filter((c) => !c.dead && c.kind === "mafia")
      .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
    if (!near || Math.hypot(near.x - player.x, near.z - player.z) > 36) return;
    this.returnFire = 0.55;
    const hit = Math.random() < 0.4;
    this.tracer(player.x, player.z, near.x + (hit ? 0 : (Math.random() - 0.5) * 6), near.z + (hit ? 0 : (Math.random() - 0.5) * 6));
    shootout.shot();
    if (hit && --near.hp <= 0) {
      near.dead = 0.01;
      near.beacon.visible = false;
      near.g.rotation.z = 0.3;
      shootout.down(this.alive, near.x, near.z);
    }
  }
}
