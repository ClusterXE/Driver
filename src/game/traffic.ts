// Городское движение: машины по полосам, светофоры, нерегулируемые перекрёстки, поезд, катера и утки.
import * as THREE from "three";
import { buildCar, cityMaterial, type CarMesh } from "./assets";
import type { Barrier } from "./city";
import { collisionOffsets, extraLength, procedural } from "./vehicles";
import { EDGES, NODES, RAIL_X, RIVER, height, lightState, type V2 } from "./map";
import { connector, endNode, lanePoints, legTangent, trimAt, startNode, type Leg } from "./nav";

export class Path {
  lens = [0];
  d = 0;
  pts: V2[];
  constructor(pts: V2[]) {
    this.pts = pts;
    for (let k = 1; k < pts.length; k++) this.lens.push(this.lens[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z));
  }
  get len() {
    return this.lens[this.lens.length - 1];
  }
  at(d: number): { x: number; z: number; h: number } {
    let k = 1;
    while (k < this.lens.length - 1 && this.lens[k] < d) k++;
    const a = this.pts[k - 1];
    const b = this.pts[k] ?? a;
    const t = Math.min(1, Math.max(0, (d - this.lens[k - 1]) / (this.lens[k] - this.lens[k - 1] || 1)));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: Math.atan2(b.x - a.x, b.z - a.z) };
  }
}

export interface Npc {
  mesh: CarMesh;
  leg: Leg;
  path: Path;
  connectorLen: number;
  holds: number;
  speed: number;
  cruise: number;
  x: number;
  z: number;
  heading: number;
  wait: number;
  ghost: number;
  stun: number;
  fleet: boolean;
  /** машина из пробки: исчезает, когда пробка рассосалась и игрок далеко */
  temp?: boolean;
  expired?: boolean;
  /** добавка к половине длины и точки столкновения вдоль кузова */
  len: number;
  offs: number[];
  /** сколько секунд водитель стоит за игроком */
  stuck?: number;
  honked?: number;
  /** сторона объезда (1 — слева, -1 — справа) и текущее смещение от полосы */
  pass?: number;
  side?: number;
}

interface Point {
  x: number;
  z: number;
  len?: number;
}

export class Traffic {
  cars: Npc[] = [];
  private group = new THREE.Group();
  private material = cityMaterial();
  private glow = new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  private locks = new Map<number, { car: Npc; t: number }>();

  // поезд
  private train = new THREE.Group();
  private trainZ = 0;
  private trainDir = 1;
  private trainWait = 22;
  private readonly trainLen = 52;
  trainActive = false;
  private closed = new Set<number>();

  private boats: { g: THREE.Group; x: number; z: number; v: number }[] = [];
  private ducks: { g: THREE.Group; x: number; z: number; phase: number }[] = [];
  private barriers: Barrier[];
  /** ограничение скорости из-за пробок и аварий */
  limit: (x: number, z: number, heading: number) => number = () => Infinity;
  /** гудок водителя, которому мешает игрок */
  onHonk: (car: Npc) => void = () => {};
  /** на время гонок город пуст */
  private empty = false;

  get hidden() {
    return this.empty;
  }
  setHidden(v: boolean) {
    this.empty = v;
    this.group.visible = !v;
    this.locks.clear();
    this.trainActive = false;
    this.train.visible = false;
    this.trainWait = 40;
    this.closed.clear();
    for (const b of this.barriers) for (const w of b.walls) w.off = true;
  }

  constructor(scene: THREE.Scene, barriers: Barrier[]) {
    this.barriers = barriers;
    scene.add(this.group, this.train);
    const models = ["car_sedan", "car_hatchback", "car_stationwagon", "compact", "car_sedan", "van", "car_hatchback", "car_police", "compact", "bus", "moto", "moto"];
    for (let k = 0; k < 52; k++) this.addCar(models[k % models.length], false);
    this.buildTrain();
    this.buildWaterLife();
  }

  private lanePath(leg: Leg) {
    const e = EDGES[leg.edge];
    const s0 = Math.min(e.len / 2, trimAt(startNode(leg)));
    return lanePoints(leg, s0, Math.max(s0, e.len - trimAt(endNode(leg))));
  }

  private nextLeg(leg: Leg): Leg {
    const n = NODES[endNode(leg)];
    let opts = n.edges.filter((i) => EDGES[i].kind === "street" && i !== leg.edge);
    if (!opts.length) opts = [leg.edge];
    const edge = opts[Math.floor(Math.random() * opts.length)];
    return { edge, dir: EDGES[edge].a === n.id ? 1 : -1 };
  }

  /** Ставит машину в очередь на участке (по ходу движения на расстоянии s) */
  addQueued(model: string, leg: Leg, s: number) {
    const car = this.addCar(model, false);
    car.temp = true;
    car.leg = leg;
    car.path = new Path(this.lanePath(leg));
    car.path.d = Math.max(0, Math.min(car.path.len - 1, s - Math.min(EDGES[leg.edge].len / 2, trimAt(startNode(leg)))));
    const p = car.path.at(car.path.d);
    car.x = p.x;
    car.z = p.z;
    car.heading = p.h;
    car.mesh.group.position.set(p.x, height(p.x, p.z), p.z);
    car.mesh.group.rotation.y = p.h;
    return car;
  }

  private addCar(model: string, fleet: boolean) {
    const mesh = procedural(model) ?? buildCar(model, this.material);
    const beam = new THREE.Mesh(new THREE.CircleGeometry(1.7, 16), this.glow);
    beam.rotation.x = -Math.PI / 2;
    beam.scale.set(1, 2, 1);
    beam.position.set(0, 0.08, 5);
    mesh.group.add(beam);
    this.group.add(mesh.group);
    const streets = EDGES.filter((e) => e.kind === "street" && e.len > 20);
    let edge = streets[0];
    for (let k = 0; k < 40; k++) {
      edge = streets[Math.floor(Math.random() * streets.length)];
      const p = edge.pts[0];
      // не у старта игрока и не друг на друге
      if (Math.hypot(p.x + 30, p.z) > 45 && !this.cars.some((c) => c.leg.edge === edge.id)) break;
    }
    const leg: Leg = { edge: edge.id, dir: Math.random() < 0.5 ? 1 : -1 };
    const car: Npc = {
      mesh, leg, path: new Path(this.lanePath(leg)), connectorLen: 0, holds: -1, speed: 0,
      cruise: model === "moto" ? 11 + Math.random() * 3 : model === "bus" ? 6 + Math.random() : 7 + Math.random() * 4, len: extraLength(model), offs: collisionOffsets(model), x: 0, z: 0, heading: 0, wait: 0, ghost: 0, stun: 0, fleet,
    };
    car.path.d = Math.random() * car.path.len * 0.6;
    const p = car.path.at(car.path.d);
    car.x = p.x;
    car.z = p.z;
    car.heading = p.h;
    this.cars.push(car);
    return car;
  }

  /** Такси нанятых водителей катаются по городу */
  setFleet(n: number) {
    let have = this.cars.filter((c) => c.fleet).length;
    while (have < n) {
      this.addCar("car_taxi", true);
      have++;
    }
  }

  clearFleet() {
    for (const c of this.cars) if (c.fleet) this.group.remove(c.mesh.group);
    this.cars = this.cars.filter((c) => !c.fleet);
  }

  private buildTrain() {
    const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
    const win = new THREE.MeshBasicMaterial({ color: 0x9fd8ff });
    const dark = lam(0x222831);
    for (let k = 0; k < 6; k++) {
      const car = new THREE.Group();
      const loco = k === 0;
      const body = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 7.8), lam(loco ? 0xc0392b : k % 2 ? 0x2f5d7c : 0x366e91));
      body.position.y = 2.1;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.35, 7.6), lam(0xd5dbe1));
      roof.position.y = 3.45;
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 6.8), dark);
      base.position.y = 0.65;
      car.add(body, roof, base);
      const windows = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.7, loco ? 2 : 6.4), win);
      windows.position.set(0, 2.5, loco ? 2.6 : 0);
      car.add(windows);
      car.children.forEach((m) => (m.castShadow = true));
      car.position.z = -k * 8.6;
      this.train.add(car);
    }
    this.train.visible = false;
  }

  private buildWaterLife() {
    const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
    for (let k = 0; k < 4; k++) {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(6, 0.8, 2.4), lam([0xffffff, 0xd9534f, 0x2f4b66, 0xf0ad4e][k]));
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.8, 3), hull.material);
      nose.position.x = 3.5;
      nose.rotation.y = Math.PI / 2;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 1.7), lam(0xe8eef3));
      cabin.position.set(-0.8, 0.85, 0);
      g.add(hull, nose, cabin);
      g.children.forEach((m) => (m.castShadow = true));
      const v = (k % 2 ? -1 : 1) * (3 + Math.random() * 2);
      const b = { g, x: -200 + k * 105, z: (RIVER.z0 + RIVER.z1) / 2 + (k % 2 ? -5 : 5), v };
      g.rotation.y = v > 0 ? 0 : Math.PI;
      this.boats.push(b);
      this.group.add(g);
    }
    const spots = [[-150, -26], [-30, -43], [28, -40], [160, -27], [0, 112], [3, 123], [92, 90]];
    for (const [x, z] of spots)
      for (let k = 0; k < 4; k++) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.35), lam(k === 0 ? 0xf5f5f5 : 0x8d6e4a));
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 0.22), lam(k === 0 ? 0xf5f5f5 : 0x2e7d4f));
        head.position.set(0.28, 0.25, 0);
        g.add(body, head);
        this.ducks.push({ g, x: x + k * 1.1, z: z + (k % 2), phase: k * 1.7 + x });
        this.group.add(g);
      }
  }

  private updateTrain(dt: number, time: number, onHorn: () => void) {
    if (!this.trainActive) {
      this.trainWait -= dt;
      if (this.trainWait <= 0) {
        this.trainActive = true;
        this.trainDir = Math.random() < 0.5 ? 1 : -1;
        this.trainZ = this.trainDir > 0 ? -300 : 290;
        this.train.visible = true;
        this.train.rotation.y = this.trainDir > 0 ? 0 : Math.PI;
      }
    } else {
      this.trainZ += this.trainDir * 17 * dt;
      this.train.position.set(RAIL_X, 0.1, this.trainZ);
      if (this.trainDir * this.trainZ > 310) {
        this.trainActive = false;
        this.train.visible = false;
        this.trainWait = 45 + Math.random() * 40;
      }
    }
    for (const b of this.barriers) {
      const ahead = (b.z - this.trainZ) * this.trainDir;
      const close = this.trainActive && ahead < 75 && ahead > -this.trainLen - 6;
      if (close && !this.closed.has(b.z)) {
        this.closed.add(b.z);
        onHorn();
      }
      if (!close) this.closed.delete(b.z);
      for (const w of b.walls) w.off = !close;
      b.arms.forEach((a, i) => {
        const side = i === 0 ? -1 : 1;
        const to = close ? 0 : -side * 1.45;
        a.rotation.x += (to - a.rotation.x) * Math.min(1, dt * 2.5);
      });
      b.lights.color.set(close && Math.sin(time * 9) > 0 ? 0xff3322 : 0x441111);
    }
  }

  crossingClosed(z: number) {
    return this.closed.has(z);
  }
  /** Задевает ли поезд точку */
  trainHits(x: number, z: number) {
    if (!this.trainActive || Math.abs(x - RAIL_X) > 2.6) return false;
    const back = (this.trainZ - z) * this.trainDir;
    return back > -5 && back < this.trainLen;
  }
  /** Расстояние до запрещающей преграды-переезда по курсу */
  crossingAhead(x: number, z: number, heading: number) {
    const fx = Math.sin(heading);
    if (Math.abs(fx) < 0.8) return Infinity;
    for (const cz of this.closed) {
      if (Math.abs(z - cz) > 6) continue;
      const d = (RAIL_X - x) * Math.sign(fx) - 7.5;
      if (d > -1.5) return d;
    }
    return Infinity;
  }

  update(dt: number, time: number, player: Point, people: Point[], night: number, onHorn: () => void) {
    this.glow.opacity = night * 0.22;
    if (this.empty) return;
    this.updateTrain(dt, time, onHorn);
    for (const b of this.boats) {
      b.x += b.v * dt;
      if (b.x > 280) b.x = -300;
      if (b.x < -300) b.x = 280;
      b.g.position.set(b.x, -1.05 + Math.sin(time * 1.7 + b.x) * 0.06, b.z);
    }
    for (const d of this.ducks) {
      const a = time * 0.25 + d.phase;
      d.g.position.set(d.x + Math.cos(a) * 2.2, (Math.abs(d.x) < 12 ? 0.1 : -1.15) + Math.sin(time * 3 + d.phase) * 0.04, d.z + Math.sin(a) * 1.4);
      d.g.rotation.y = -a - Math.PI / 2;
    }

    for (const [k, l] of this.locks) if ((l.t -= dt) <= 0) this.locks.delete(k);

    const gone = this.cars.filter((c) => c.expired && Math.hypot(c.x - player.x, c.z - player.z) > 60);
    if (gone.length) {
      for (const c of gone) this.group.remove(c.mesh.group);
      this.cars = this.cars.filter((c) => !gone.includes(c));
    }

    for (const c of this.cars) {
      c.ghost = Math.max(0, c.ghost - dt);
      c.stun = Math.max(0, c.stun - dt);
      const turning = c.path.d < c.connectorLen;
      let target = turning ? c.cruise * 0.65 : c.cruise;
      const fx = Math.sin(c.heading);
      const fz = Math.cos(c.heading);
      let blocked = false;
      const check = (o: Point, reach: number, width = 1.9) => {
        const dx = o.x - c.x;
        const dz = o.z - c.z;
        if (Math.abs(dx) > reach + 5 || Math.abs(dz) > reach + 5) return;
        const gap = c.len + (o.len ?? 0);
        const ahead = dx * fx + dz * fz - gap;
        const side = Math.abs(dx * fz - dz * fx);
        if (ahead > 0.5 && ahead < reach && side < width) {
          target = Math.min(target, ahead < 6.8 ? 0 : (ahead - 6.8) * 1.6);
          blocked = true;
        }
      };
      // стоящий игрок: сначала гудим, потом объезжаем
      const pdx = player.x - c.x;
      const pdz = player.z - c.z;
      const pAhead = pdx * fx + pdz * fz;
      const pLeft = pdx * fz - pdz * fx;
      const inWay = pAhead > 0 && pAhead < 11 && Math.abs(pLeft) < 2.3;
      const still = Math.abs((player as { speed?: number }).speed ?? 0) < 0.8;
      if (!c.pass) {
        if (still && inWay && c.speed < 1) {
          c.stuck = (c.stuck ?? 0) + dt;
          if (c.stuck > 0.9 && !c.honked) {
            c.honked = 1;
            this.onHonk(c);
          }
          if (c.stuck > 2.2 && c.honked === 1) {
            c.honked = 2;
            this.onHonk(c);
          }
          if (c.stuck > 3.4) c.pass = pLeft > 0.4 ? -1 : 1;
        } else {
          c.stuck = 0;
          c.honked = 0;
        }
      } else if (pAhead < -(6 + c.len) || Math.hypot(pdx, pdz) > 18 || (!still && pAhead > 0)) {
        c.pass = 0;
        c.stuck = 0;
        c.honked = 0;
      }
      if (c.ghost <= 0) for (const o of this.cars) if (o !== c && !c.pass) check(o, 12);
      // игрока не проезжают насквозь: мимо только по соседней полосе
      if (!c.pass) check(player, 14);
      else target = Math.min(target, Math.abs((c.side ?? 0)) > 2.6 || pAhead > 6 ? 4.5 : 1.6);
      for (const p of people) check(p, 11);
      target = Math.min(target, this.limit(c.x, c.z, c.heading));

      // конец полосы: светофор или очередь на перекрёстке
      const nodeId = endNode(c.leg);
      const node = NODES[nodeId];
      const left = c.path.len - c.path.d - 2.3;
      const stopAt = (d: number) => (target = Math.min(target, d <= 0.2 ? 0 : Math.sqrt(2 * 5 * d)));
      if (node.signal) {
        const axis = Math.abs(legTangent(c.leg, false).x) > 0.5;
        const l = lightState(time, nodeId, axis);
        if (l.s !== "g" && left > -1 && left < 22 && !(l.s === "y" && left < 4)) stopAt(left);
      } else if (node.edges.length > 2 && left < 9) {
        const lock = this.locks.get(nodeId);
        if (!lock || lock.car === c) {
          this.locks.set(nodeId, { car: c, t: 4 });
          c.holds = nodeId;
        } else if (left > -1) {
          stopAt(left);
          blocked = true;
        }
      }
      const cross = this.crossingAhead(c.x, c.z, c.heading);
      if (cross < 20) stopAt(cross);

      if (blocked && c.speed < 0.5) {
        c.wait += dt;
        if (c.wait > 7) {
          c.ghost = 2.5;
          c.wait = 0;
        }
      } else c.wait = 0;
      if (c.stun > 0) target = 0;
      c.speed += Math.max(-18 * dt, Math.min(4.5 * dt, target - c.speed));
      c.path.d += Math.max(0, c.speed) * dt;

      if (c.holds >= 0 && c.holds === startNode(c.leg) && c.path.d > c.connectorLen + 3) {
        if (this.locks.get(c.holds)?.car === c) this.locks.delete(c.holds);
        c.holds = -1;
      }
      if (c.path.d >= c.path.len) {
        const extra = c.path.d - c.path.len;
        const next = this.nextLeg(c.leg);
        const lane = this.lanePath(next);
        const from = c.path.pts[c.path.pts.length - 1];
        const bend = connector(from, legTangent(c.leg, false), lane[0], legTangent(next, true));
        const path = new Path([from, ...bend, ...lane]);
        c.connectorLen = path.lens[bend.length + 1];
        c.path = path;
        c.path.d = extra;
        c.leg = next;
      }
      const p = c.path.at(c.path.d);
      const want = (c.pass ?? 0) * 3.7;
      c.side = (c.side ?? 0) + (want - (c.side ?? 0)) * Math.min(1, dt * (c.speed > 0.3 ? 2.2 : 0.4));
      if (Math.abs(c.side) < 0.02 && !c.pass) c.side = 0;
      c.x = p.x + Math.cos(p.h) * c.side;
      c.z = p.z - Math.sin(p.h) * c.side;
      c.heading = p.h + (want - c.side) * 0.09;
      const y = height(c.x, c.z);
      c.mesh.group.position.set(c.x, y + 0.02, c.z);
      c.mesh.group.rotation.set(-Math.atan2(height(c.x + fx * 1.5, c.z + fz * 1.5) - height(c.x - fx * 1.5, c.z - fz * 1.5), 3), c.heading, 0, "YXZ");
      for (const w of c.mesh.wheels) w.rotation.x += (c.speed * dt) / 0.33;
    }
  }
}
