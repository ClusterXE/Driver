// Неуправляемый транспорт и курьеры: трамваи, надземное метро, лодки, самолёты,
// робокурьеры и велокурьеры на тротуарах.
import * as THREE from "three";
import { signBoard } from "./decor";
import { CANAL, RAIL_X, RIVER, X, Z, hasH, hasV, height, zoneOf, type V2 } from "./map";
import { lam, lit, mergeMeshes, part, wheel } from "./vehicles";

/** замкнутый маршрут со скруглёнными углами */
class Loop {
  private pts: V2[] = [];
  private acc: number[] = [0];
  len = 0;
  constructor(corners: V2[], radius: number) {
    const n = corners.length;
    for (let i = 0; i < n; i++) {
      const a = corners[(i + n - 1) % n];
      const c = corners[i];
      const b = corners[(i + 1) % n];
      const la = Math.hypot(a.x - c.x, a.z - c.z);
      const lb = Math.hypot(b.x - c.x, b.z - c.z);
      const p = { x: c.x + ((a.x - c.x) / la) * radius, z: c.z + ((a.z - c.z) / la) * radius };
      const q = { x: c.x + ((b.x - c.x) / lb) * radius, z: c.z + ((b.z - c.z) / lb) * radius };
      for (let s = 0; s <= 8; s++) {
        const t = s / 8;
        const u = 1 - t;
        this.pts.push({ x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, z: u * u * p.z + 2 * u * t * c.z + t * t * q.z });
      }
    }
    this.pts.push(this.pts[0]);
    for (let i = 1; i < this.pts.length; i++) this.acc.push(this.acc[i - 1] + Math.hypot(this.pts[i].x - this.pts[i - 1].x, this.pts[i].z - this.pts[i - 1].z));
    this.len = this.acc[this.acc.length - 1];
  }
  at(d: number) {
    d = ((d % this.len) + this.len) % this.len;
    let k = 1;
    while (k < this.acc.length - 1 && this.acc[k] < d) k++;
    const a = this.pts[k - 1];
    const b = this.pts[k];
    const t = (d - this.acc[k - 1]) / (this.acc[k] - this.acc[k - 1] || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: Math.atan2(b.x - a.x, b.z - a.z) };
  }
}

interface Tram {
  cars: THREE.Group[];
  d: number;
  speed: number;
  stop: number;
  next: number;
}
interface Walker {
  g: THREE.Group;
  kind: "robot" | "bike";
  loop: Loop;
  d: number;
  speed: number;
  x: number;
  z: number;
  scare: number;
  wheels: THREE.Object3D[];
  seed: number;
}
type Floater = { g: THREE.Group; update: (t: number, dt: number) => void };

const TRAM_CAR = 6.4;
const CAR_GAP = TRAM_CAR + 0.5;
const METRO_Y = 8.6;
const METRO_Z = (RIVER.z0 + RIVER.z1) / 2;

export class Transit {
  private group = new THREE.Group();
  private trams: Tram[] = [];
  private tramLoop: Loop;
  private walkers: Walker[] = [];
  private floaters: Floater[] = [];
  private metro = new THREE.Group();
  private metroX = -340;
  private metroDir = 1;
  private metroWait = 4;
  /** точки трамваев: перед ними тормозят машины трафика */
  blockers: { x: number; z: number; len: number }[] = [];
  /** на время гонки трамваи и курьеры уходят с дорог */
  private cleared = false;

  setCleared(v: boolean) {
    this.cleared = v;
    this.blockers = [];
    for (const t of this.trams) for (const c of t.cars) c.visible = !v;
    for (const w of this.walkers) w.g.visible = !v;
  }

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.tramLoop = new Loop([{ x: X[1], z: Z[2] }, { x: X[6], z: Z[2] }, { x: X[6], z: Z[3] }, { x: X[1], z: Z[3] }], 8);
    this.buildRails();
    for (let i = 0; i < 3; i++) this.addTram((this.tramLoop.len * i) / 3 + 30, i);
    this.buildMetro();
    // рельсы и эстакада неподвижны — склеиваем
    mergeMeshes(this.group);
    for (const car of this.metro.children) mergeMeshes(car);
    this.buildBoats();
    this.buildSky();
    this.buildCouriers();
  }

  // ---------- трамваи ----------
  private buildRails() {
    const metal = lam(0x8b939e);
    const step = 3;
    for (let d = 0; d < this.tramLoop.len; d += step) {
      const a = this.tramLoop.at(d);
      const b = this.tramLoop.at(d + step);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const h = Math.atan2(b.x - a.x, b.z - a.z);
      const ya = height(a.x, a.z);
      const yb = height(b.x, b.z);
      for (const s of [-0.65, 0.65]) {
        const rail = part(this.group, metal, (a.x + b.x) / 2 + Math.cos(h) * s, (ya + yb) / 2 + 0.07, (a.z + b.z) / 2 - Math.sin(h) * s, 0.13, 0.08, len + 0.15);
        rail.rotation.set(-Math.atan2(yb - ya, len), h, 0, "YXZ");
        rail.castShadow = false;
      }
    }
  }

  private addTram(d: number, k: number) {
    const color = [0xd33a2c, 0xe8b01e, 0x1f8a5b][k % 3];
    const cars = [0, 1].map((n) => {
      const g = new THREE.Group();
      part(g, lam(color), 0, 1.05, 0, 2.1, 1, TRAM_CAR);
      part(g, lam(0x14181f), 0, 1.95, 0, 2.02, 0.8, TRAM_CAR - 0.2);
      for (let z = -TRAM_CAR / 2 + 0.1; z <= TRAM_CAR / 2; z += 1.55) part(g, lam(color), 0, 1.95, z, 2.12, 0.82, 0.13);
      part(g, lam(0xf0ece0), 0, 2.55, 0, 2.1, 0.4, TRAM_CAR);
      part(g, lam(0x3a404a), 0, 0.42, 0, 1.6, 0.35, TRAM_CAR - 1);
      if (n === 0) {
        part(g, lit(0xfff2c0), 0, 1.1, TRAM_CAR / 2 + 0.03, 0.9, 0.22, 0.05);
        // пантограф
        const a = part(g, lam(0x222831), 0, 3.15, 0.5, 0.08, 0.95, 0.08);
        a.rotation.x = 0.5;
        part(g, lam(0x222831), 0, 3.55, 0.75, 1.5, 0.07, 0.1);
      } else part(g, lit(0xc02a2a), 0, 1.1, -TRAM_CAR / 2 - 0.03, 0.9, 0.2, 0.05);
      mergeMeshes(g);
      this.group.add(g);
      return g;
    });
    this.trams.push({ cars, d, speed: 0, stop: 0, next: d + 90 });
  }

  private updateTrams(dt: number, player: V2) {
    this.blockers = [];
    for (const t of this.trams) {
      const front = this.tramLoop.at(t.d + TRAM_CAR / 2 + 4);
      const near = this.tramLoop.at(t.d + TRAM_CAR / 2 + 9);
      let target = 7;
      if ([front, near].some((p) => Math.hypot(player.x - p.x, player.z - p.z) < 2.1)) target = 0;
      // остановка каждые ~90 метров
      if (t.d >= t.next) {
        t.stop = 4;
        t.next = t.d + 80 + Math.random() * 50;
      }
      if (t.stop > 0) {
        t.stop -= dt;
        target = 0;
      }
      t.speed += Math.max(-7 * dt, Math.min(2.2 * dt, target - t.speed));
      t.d += Math.max(0, t.speed) * dt;
      t.cars.forEach((g, n) => {
        const c = t.d - n * CAR_GAP;
        const a = this.tramLoop.at(c + 2.4);
        const b = this.tramLoop.at(c - 2.4);
        const x = (a.x + b.x) / 2;
        const z = (a.z + b.z) / 2;
        const ya = height(a.x, a.z);
        const yb = height(b.x, b.z);
        g.position.set(x, (ya + yb) / 2, z);
        g.rotation.set(-Math.atan2(ya - yb, 4.8), Math.atan2(a.x - b.x, a.z - b.z), 0, "YXZ");
        for (const o of [-2.2, 0, 2.2]) {
          const p = this.tramLoop.at(c + o);
          this.blockers.push({ x: p.x, z: p.z, len: 0.5 });
        }
      });
    }
  }

  // ---------- надземное метро над рекой ----------
  private buildMetro() {
    const concrete = lam(0x8d939c);
    part(this.group, concrete, 180, METRO_Y - 0.35, METRO_Z, 920, 0.5, 4.2);
    for (const s of [-1, 1]) {
      part(this.group, lam(0x4a5059), 180, METRO_Y, METRO_Z + s * 1.95, 920, 0.3, 0.2);
      part(this.group, lam(0x2a2f36), 180, METRO_Y - 0.06, METRO_Z + s * 0.7, 920, 0.1, 0.16);
    }
    for (let x = -272; x <= 636; x += 16) {
      // опоры не встают на мостах и в канале
      if (X.some((v) => Math.abs(x - v) < 10) || (x > CANAL.x0 - 3 && x < CANAL.x1 + 3) || Math.abs(x - 330) < 8 || Math.abs(x - 560) < 8) continue;
      part(this.group, concrete, x, (METRO_Y - 2.6) / 2, METRO_Z, 1.2, METRO_Y + 1.4, 1.6);
      part(this.group, concrete, x, METRO_Y - 0.8, METRO_Z, 1.8, 0.4, 3.6);
    }
    // станция
    part(this.group, lam(0x5b626d), 28, METRO_Y - 0.15, METRO_Z + 3.4, 26, 0.3, 2.6);
    part(this.group, lam(0x1b1e24), 28, METRO_Y + 3.3, METRO_Z + 3.4, 24, 0.2, 3);
    for (let x = 17; x <= 39; x += 7.3) part(this.group, lam(0x3a404a), x, METRO_Y + 1.6, METRO_Z + 4.4, 0.2, 3.3, 0.2);
    const sign = signBoard("МЕТРО", "#14161a", "станция «Речная»", 5);
    sign.position.set(28, METRO_Y - 1.6, METRO_Z + 4.9);
    sign.children.slice(2).forEach((c) => (c.visible = false));
    this.group.add(sign);
    for (let k = 0; k < 4; k++) {
      const car = new THREE.Group();
      part(car, lam(0xd9dee5), 0, 1.2, 0, 9.4, 2, 2.6);
      part(car, lam(0x1a56c4), 0, 0.65, 0, 9.45, 0.35, 2.65);
      part(car, lit(0xbfe3ff), 0, 1.6, 0, 8.4, 0.65, 2.66);
      for (let x = -3.2; x <= 3.2; x += 1.6) part(car, lam(0xd9dee5), x, 1.6, 0, 0.18, 0.67, 2.7);
      part(car, lam(0x8d939c), 0, 2.35, 0, 8.6, 0.25, 2.2);
      car.position.x = -k * 10;
      this.metro.add(car);
    }
    this.group.add(this.metro);
  }

  private updateMetro(dt: number) {
    if (this.metroWait > 0) {
      this.metroWait -= dt;
      this.metro.visible = false;
      return;
    }
    this.metro.visible = true;
    const toStation = (28 + this.metroDir * 15 - this.metroX) * this.metroDir;
    const v = toStation > 0 ? Math.max(3, Math.min(24, toStation * 0.45)) : Math.min(24, 3 - toStation * 0.6);
    const before = this.metroX;
    this.metroX += this.metroDir * v * dt;
    if ((before - (28 + this.metroDir * 15)) * (this.metroX - (28 + this.metroDir * 15)) <= 0) this.metroWait = 5;
    if (this.metroDir * this.metroX > (this.metroDir > 0 ? 660 : 320)) {
      this.metroDir = -this.metroDir;
      this.metroX = this.metroDir > 0 ? -340 : 660;
      this.metroWait = 14 + Math.random() * 20;
    }
    this.metro.position.set(this.metroX, METRO_Y, METRO_Z);
    this.metro.rotation.y = this.metroDir > 0 ? 0 : Math.PI;
  }

  // ---------- лодки ----------
  private boat(kind: "speed" | "barge" | "sail" | "ferry" | "gondola", color: number) {
    const g = new THREE.Group();
    const nose = (w: number, at: number) => {
      const n = new THREE.Mesh(new THREE.CylinderGeometry(w, w, 0.7, 3), lam(color));
      n.rotation.y = Math.PI / 2;
      n.position.x = at;
      g.add(n);
    };
    if (kind === "speed") {
      part(g, lam(color), 0, 0, 0, 3.4, 0.6, 1.5);
      nose(0.75, 2.05);
      part(g, lit(0x9fd8ff), 0.4, 0.55, 0, 0.1, 0.45, 1.1);
      for (let i = 1; i < 6; i++) for (const s of [-1, 1]) part(g, lit(0xdff4ff), -1.8 - i * 0.9, -0.25, s * i * 0.32, 0.7, 0.05, 0.16).castShadow = false;
    } else if (kind === "barge") {
      part(g, lam(color), 0, 0.1, 0, 13, 0.9, 3.8);
      nose(1.9, 7.4);
      part(g, lam(0xe8eef3), -5, 1.4, 0, 2.4, 1.8, 2.8);
      [0xc0392b, 0x2e7d32, 0x1f5fd0, 0xd9a11e, 0x7a7f87].forEach((c, i) => part(g, lam(c), -2.4 + i * 1.8, 1.1 + (i % 2) * 0.2, 0, 1.6, 1.1 + (i % 2) * 0.4, 2.8));
    } else if (kind === "sail") {
      part(g, lam(color), 0, 0, 0, 3, 0.55, 1.3);
      nose(0.65, 1.8);
      part(g, lam(0x6d4729), 0, 2, 0, 0.1, 3.6, 0.1);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3, 3), lam(0xf8fafc));
      sail.scale.z = 0.08;
      sail.position.set(-0.55, 2.2, 0);
      g.add(sail);
    } else if (kind === "ferry") {
      part(g, lam(color), 0, 0.1, 0, 8, 0.9, 3.6);
      nose(1.8, 4.9);
      part(g, lam(0xf1f5f9), -0.4, 1.35, 0, 5.6, 1.5, 2.8);
      part(g, lit(0xffe3a1), -0.4, 1.5, 0, 5.65, 0.55, 2.85);
      part(g, lam(0xc0392b), -1.6, 2.6, 0, 0.8, 1, 0.8);
      for (let i = 0; i < 5; i++) part(g, lam([0xec4899, 0x3b82f6, 0x10b981, 0xf97316, 0x8b5cf6][i]), 2.6 + (i % 2) * 0.7, 0.95, -1.2 + i * 0.6, 0.35, 0.8, 0.35);
    } else {
      part(g, lam(color), 0, 0, 0, 3.6, 0.35, 0.9);
      for (const s of [-1.9, 1.9]) part(g, lam(color), s, 0.3, 0, 0.25, 0.8, 0.3);
      part(g, lam(0x1f2937), -1.3, 0.9, 0, 0.35, 1.1, 0.35);
      part(g, lam(0xf2d7b6), -1.3, 1.62, 0, 0.3, 0.3, 0.3);
      part(g, lam(0xc0392b), 0.3, 0.42, 0, 0.7, 0.5, 0.55);
    }
    this.group.add(g);
    return g;
  }

  private buildBoats() {
    const run = (kind: Parameters<Transit["boat"]>[0], color: number, lane: number, v: number, x0: number) => {
      const g = this.boat(kind, color);
      let x = x0;
      this.floaters.push({
        g,
        update: (t, dt) => {
          x += v * dt;
          if (x > 660) x = -300;
          if (x < -300) x = 660;
          g.position.set(x, -0.95 + Math.sin(t * 1.9 + lane) * 0.07, METRO_Z + lane);
          g.rotation.y = v > 0 ? 0 : Math.PI;
        },
      });
    };
    run("speed", 0xf8fafc, -8, 14, -60);
    run("speed", 0xd33a2c, 8, -12, 180);
    run("barge", 0x3a4250, -4, 2.6, -190);
    run("barge", 0x5b3a2e, 4, -2.2, 420);
    run("sail", 0x1f5fd0, 9, -3, -120);
    run("ferry", 0x14532d, -9, 4, 60);
    // гондолы на канале
    for (let i = 0; i < 4; i++) {
      const g = this.boat("gondola", i % 2 ? 0x111418 : 0x5b2a1e);
      this.floaters.push({
        g,
        update: (t) => {
          const u = (t * 0.012 + i / 4) % 1;
          const down = u < 0.5;
          const z = -8 + (down ? u * 2 : 2 - u * 2) * 190;
          g.position.set((CANAL.x0 + CANAL.x1) / 2 + (down ? -2.6 : 2.6), -1.05 + Math.sin(t * 2 + i) * 0.05, z);
          g.rotation.y = down ? -Math.PI / 2 : Math.PI / 2;
        },
      });
    }
    // парусники на загородном озере
    for (let i = 0; i < 3; i++) {
      const g = this.boat("sail", [0xd33a2c, 0x0f766e, 0x7c3aed][i]);
      g.scale.setScalar(0.8);
      this.floaters.push({
        g,
        update: (t) => {
          const a = t * 0.09 + (i * Math.PI * 2) / 3;
          g.position.set(566 + Math.cos(a) * (9 + i * 4), 0.35, 62 + Math.sin(a) * (7 + i * 3));
          g.rotation.y = -a - Math.PI / 2;
        },
      });
    }
  }

  // ---------- небо ----------
  private buildSky() {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const c = [0xd33a2c, 0x1f5fd0, 0x2b2f36][i];
      part(g, lam(0xf1f5f9), 0, 0, 0, 1.4, 1.4, 9);
      part(g, lam(c), 0, 0, 0.6, 12, 0.18, 2);
      part(g, lam(c), 0, 0, -4, 4.5, 0.15, 1.1);
      part(g, lam(c), 0, 1.3, -4, 0.18, 2, 1.2);
      this.group.add(g);
      const v = 17 + i * 6;
      this.floaters.push({
        g,
        update: (t) => {
          const u = ((t * v + i * 500) % 1400) - 600;
          g.position.set(i % 2 ? u : -u + 200, 40 + i * 6, -130 + i * 150);
          g.rotation.y = i % 2 ? Math.PI / 2 : -Math.PI / 2;
        },
      });
    }
    // стаи чаек над рекой и озером
    for (const [cx, cz] of [[-100, -34], [140, -34], [566, 60]]) {
      const g = new THREE.Group();
      const birds = Array.from({ length: 7 }, () => {
        const b = new THREE.Group();
        const wings = [-1, 1].map((s) => part(b, lam(0xf8fafc), s * 0.38, 0, 0, 0.75, 0.06, 0.24));
        g.add(b);
        return { b, wings };
      });
      this.group.add(g);
      this.floaters.push({
        g,
        update: (t) =>
          birds.forEach(({ b, wings }, i) => {
            const a = t * 0.35 + i * 0.9 + cx;
            b.position.set(cx + Math.cos(a) * (8 + i * 2), 9 + Math.sin(t + i) * 1.5 + i * 0.3, cz + Math.sin(a) * (6 + i));
            b.rotation.y = -a;
            wings.forEach((w, k) => (w.rotation.z = (k ? 1 : -1) * Math.sin(t * 9 + i) * 0.45));
          }),
      });
    }
  }

  // ---------- курьеры на тротуарах ----------
  private robot() {
    const g = new THREE.Group();
    part(g, lam(0xb8bfc9), 0, 0.68, 0, 0.82, 0.62, 1.05);
    part(g, lam(0xd8dde4), 0, 1.03, 0, 0.86, 0.1, 1.09);
    part(g, lam(0x3a404a), 0, 0.33, 0, 0.66, 0.14, 0.95);
    // фары-глазки: два вертикальных прямоугольника
    for (const s of [-0.17, 0.17]) part(g, lit(0xeafcff), s, 0.74, 0.535, 0.11, 0.3, 0.03);
    part(g, lam(0x3a404a), -0.27, 1.6, -0.35, 0.045, 1.05, 0.045);
    part(g, lit(0xff5a4a), -0.27, 2.16, -0.35, 0.12, 0.12, 0.12);
    const wheels: THREE.Object3D[] = [];
    for (const x of [-0.45, 0.45]) for (const z of [-0.36, 0, 0.36]) wheels.push(wheel(g, x, 0.19, z, 0.18, 0.14));
    return { g, wheels };
  }

  private bike() {
    const g = new THREE.Group();
    const yellow = lam(0xfacc15);
    const frame = lam(0x2b2f36);
    const wheels = [0.62, -0.62].map((z) => {
      const w = new THREE.Group();
      w.position.set(0, 0.42, z);
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 6, 16), frame);
      tyre.rotation.y = Math.PI / 2;
      w.add(tyre);
      part(w, lam(0x8b939e), 0, 0, 0, 0.04, 0.7, 0.04);
      g.add(w);
      return w as THREE.Object3D;
    });
    part(g, frame, 0, 0.66, 0, 0.08, 0.1, 1.1);
    part(g, frame, 0, 0.85, 0.55, 0.08, 0.55, 0.08);
    part(g, frame, 0, 1.13, 0.55, 0.62, 0.07, 0.07);
    const torso = part(g, yellow, 0, 1.45, 0, 0.5, 0.72, 0.36);
    torso.rotation.x = 0.35;
    part(g, lam(0xe8b48c), 0, 2, 0.2, 0.32, 0.32, 0.32);
    part(g, yellow, 0, 2.2, 0.2, 0.38, 0.14, 0.38);
    for (const s of [-0.16, 0.16]) part(g, lam(0x2d3748), s, 0.85, 0.05, 0.16, 0.65, 0.2).rotation.x = -0.4;
    // квадратный жёлтый ранец
    part(g, yellow, 0, 1.62, -0.42, 0.72, 0.72, 0.42);
    part(g, frame, 0, 1.62, -0.64, 0.4, 0.1, 0.02);
    return { g, wheels };
  }

  private buildCouriers() {
    let n = 0;
    for (let i = 0; i < X.length - 1; i++)
      for (let j = 0; j < Z.length - 1; j++) {
        const x0 = X[i] + 6.3;
        const x1 = X[i + 1] - 6.3;
        const z0 = Z[j] + 6.3;
        const z1 = Z[j + 1] - 6.3;
        // только кварталы, окружённые улицами, без воды, рельсов и парка
        if (!hasH(i, j) || !hasH(i, j + 1) || !hasV(i, j) || !hasV(i + 1, j)) continue;
        if (zoneOf(i, j) === "river" || zoneOf(i, j) === "park" || (RAIL_X > x0 && RAIL_X < x1) || (CANAL.x0 > x0 && CANAL.x0 < x1 && z1 > CANAL.z0)) continue;
        const loop = new Loop([{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }], 1.5);
        const kind = n % 2 ? "bike" : "robot";
        const m = kind === "bike" ? this.bike() : this.robot();
        mergeMeshes(m.g, m.wheels as THREE.Object3D[]);
        this.group.add(m.g);
        this.walkers.push({ ...m, kind, loop, d: (n * 37) % loop.len, speed: kind === "bike" ? 4.6 : 2.1, x: 0, z: 0, scare: 0, seed: (n * 0.618) % 1 });
        n++;
      }
  }

  private updateWalkers(dt: number, focus: V2, player: V2 & { speed: number }, night: number) {
    for (const w of this.walkers) {
      // ночью на смене остаётся меньше половины курьеров
      const asleep = w.seed < night * 0.65;
      w.scare = Math.max(0, w.scare - dt);
      const near = Math.hypot(player.x - w.x, player.z - w.z);
      const ahead = w.loop.at(w.d + 2.2);
      const blocked = Math.hypot(player.x - ahead.x, player.z - ahead.z) < 2.6;
      if (!asleep && !blocked && w.scare <= 0) w.d += w.speed * dt;
      const p = w.loop.at(w.d);
      w.x = p.x;
      w.z = p.z;
      w.g.visible = !asleep && Math.abs(p.x - focus.x) + Math.abs(p.z - focus.z) < 110;
      if (!w.g.visible) continue;
      const hop = w.scare > 1 ? (w.scare - 1) * 1.2 : 0;
      w.g.position.set(p.x, height(p.x, p.z) + 0.14 + hop, p.z);
      w.g.rotation.y = p.h;
      if (near > 0 && !blocked && w.scare <= 0) for (const q of w.wheels) q.rotation.x += (w.speed * dt) / (w.kind === "bike" ? 0.42 : 0.18);
    }
  }

  /** машина задела курьера на тротуаре: тот отпрыгивает */
  bump(x: number, z: number) {
    if (this.cleared) return false;
    const w = this.walkers.find((q) => q.g.visible && q.scare <= 0 && Math.hypot(q.x - x, q.z - z) < 1.7);
    if (!w) return null;
    w.scare = 2.4;
    return w.kind;
  }

  /** толчок от трамвая: нормаль и глубина */
  hit(x: number, z: number, r: number) {
    if (this.cleared) return null;
    for (const b of this.blockers) {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < r + 1.15 && d > 0.01) return { nx: (x - b.x) / d, nz: (z - b.z) / d, push: r + 1.15 - d };
    }
    return null;
  }

  update(dt: number, time: number, focus: V2, player: V2 & { speed: number }, night: number) {
    if (!this.cleared) this.updateTrams(dt, player);
    this.updateMetro(dt);
    for (const f of this.floaters) f.update(time, dt);
    if (!this.cleared) this.updateWalkers(dt, focus, player, night);
  }
}
