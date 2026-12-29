import * as THREE from "three";
import { buildCar, type CarMesh } from "./assets";
import { GRID, HALF, LANE, NODES, PERIOD, ROAD_HALF, ROAD_Y, TILE, hasLight, lightState, nodePos, type V2 } from "./city";

export function makePerson(color: number) {
  const g = new THREE.Group();
  const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.7, 2, 8), mat(color));
  body.position.y = 1.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), mat(0xf1c7a3));
  head.position.y = 2.25;
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.3), mat(0x2d3748));
  legs.position.y = 0.3;
  for (const m of [body, head, legs]) {
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

interface Npc {
  mesh: CarMesh;
  from: [number, number];
  to: [number, number];
  pts: V2[];
  lens: number[];
  d: number;
  turning: boolean;
  speed: number;
  cruise: number;
  x: number;
  z: number;
  heading: number;
  wait: number;
  ghost: number;
  stun: number;
  fleet: boolean;
}

interface Ped {
  mesh: THREE.Group;
  x: number;
  z: number;
  horizontalRoad: boolean;
  t: number; // позиция поперёк дороги -6..6
  dir: number;
  pause: number;
  scare: number;
}

export interface Obstacle {
  x: number;
  z: number;
}

export class Traffic {
  cars: Npc[] = [];
  peds: Ped[] = [];
  private group = new THREE.Group();
  private material: THREE.Material;
  private glow: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, material: THREE.Material) {
    this.material = material;
    this.glow = new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    scene.add(this.group);
    const models = ["car_sedan", "car_hatchback", "car_stationwagon", "car_sedan", "car_hatchback", "car_police"];
    for (let k = 0; k < 18; k++) this.addCar(models[k % models.length], false);
    this.spawnPeds();
  }

  private addCar(model: string, fleet: boolean) {
    const mesh = buildCar(model, this.material);
    const beam = new THREE.Mesh(new THREE.CircleGeometry(1.7, 16), this.glow);
    beam.rotation.x = -Math.PI / 2;
    beam.scale.set(1, 2, 1);
    beam.position.set(0, 0.08, 5);
    mesh.group.add(beam);
    this.group.add(mesh.group);
    let i = 0;
    let j = 0;
    let ni = 0;
    let nj = 0;
    for (;;) {
      i = Math.floor(Math.random() * NODES);
      j = Math.floor(Math.random() * NODES);
      [ni, nj] = this.neighbour(i, j, null);
      // не спавним рядом с игроком
      if (Math.abs(nodePos(i)) > 50 || Math.abs(nodePos(j)) > 50) break;
    }
    const car: Npc = {
      mesh, from: [i, j], to: [ni, nj], pts: [], lens: [], d: 0, turning: false, speed: 0,
      cruise: 7 + Math.random() * 4, x: 0, z: 0, heading: 0, wait: 0, ghost: 0, stun: 0, fleet,
    };
    this.setStraight(car);
    car.d = Math.random() * car.lens[car.lens.length - 1] * 0.7;
    this.sample(car);
    this.cars.push(car);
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

  private neighbour(i: number, j: number, prev: [number, number] | null): [number, number] {
    const opts: [number, number][] = [];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= NODES || b >= NODES) continue;
      if (prev && a === prev[0] && b === prev[1]) continue;
      opts.push([a, b]);
    }
    return opts[Math.floor(Math.random() * opts.length)];
  }

  private lanePoint(a: [number, number], b: [number, number], at: "start" | "end"): V2 {
    const dx = Math.sign(b[0] - a[0]);
    const dz = Math.sign(b[1] - a[1]);
    const n = at === "start" ? a : b;
    const s = at === "start" ? ROAD_HALF : -ROAD_HALF;
    return { x: nodePos(n[0]) + dx * s - dz * LANE, z: nodePos(n[1]) + dz * s + dx * LANE };
  }

  private setPath(c: Npc, pts: V2[]) {
    c.pts = pts;
    c.lens = [0];
    for (let k = 1; k < pts.length; k++) c.lens.push(c.lens[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z));
    c.d = 0;
  }

  private setStraight(c: Npc) {
    c.turning = false;
    this.setPath(c, [this.lanePoint(c.from, c.to, "start"), this.lanePoint(c.from, c.to, "end")]);
  }

  private setTurn(c: Npc) {
    const next = this.neighbour(c.to[0], c.to[1], c.from);
    const a = this.lanePoint(c.from, c.to, "end");
    const b = this.lanePoint(c.to, next, "start");
    const inX = c.to[0] !== c.from[0];
    const outX = next[0] !== c.to[0];
    const ctrl = inX === outX ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : inX ? { x: b.x, z: a.z } : { x: a.x, z: b.z };
    const pts: V2[] = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const u = 1 - t;
      pts.push({ x: u * u * a.x + 2 * u * t * ctrl.x + t * t * b.x, z: u * u * a.z + 2 * u * t * ctrl.z + t * t * b.z });
    }
    c.from = c.to;
    c.to = next;
    c.turning = true;
    this.setPath(c, pts);
  }

  private sample(c: Npc) {
    let k = 1;
    while (k < c.lens.length - 1 && c.lens[k] < c.d) k++;
    const a = c.pts[k - 1];
    const b = c.pts[k];
    const t = Math.min(1, Math.max(0, (c.d - c.lens[k - 1]) / (c.lens[k] - c.lens[k - 1] || 1)));
    c.x = a.x + (b.x - a.x) * t;
    c.z = a.z + (b.z - a.z) * t;
    c.heading = Math.atan2(b.x - a.x, b.z - a.z);
  }

  private spawnPeds() {
    const colors = [0x3b82f6, 0xec4899, 0x10b981, 0x8b5cf6, 0xf97316, 0x64748b];
    let n = 0;
    for (let i = 0; i < GRID; i++) {
      for (let j = 0; j < GRID; j++) {
        const vr = i % PERIOD === 0;
        const hr = j % PERIOD === 0;
        if (vr === hr) continue;
        // то же правило, что и у «зебр» в city.ts
        if ((hr ? i : j) % PERIOD !== 2 || (i + j) % 3 !== 0) continue;
        if (n++ % 2) continue;
        const mesh = makePerson(colors[n % colors.length]);
        this.group.add(mesh);
        this.peds.push({
          mesh, x: i * TILE - HALF, z: j * TILE - HALF, horizontalRoad: hr,
          t: Math.random() < 0.5 ? -5.6 : 5.6, dir: 1, pause: Math.random() * 6, scare: 0,
        });
      }
    }
    for (const p of this.peds) p.dir = p.t < 0 ? 1 : -1;
  }

  pedPos(p: Ped): V2 {
    return p.horizontalRoad ? { x: p.x, z: p.z + p.t } : { x: p.x + p.t, z: p.z };
  }

  update(dt: number, time: number, player: Obstacle, night: number) {
    this.glow.opacity = night * 0.22;
    for (const p of this.peds) {
      p.scare = Math.max(0, p.scare - dt);
      if (p.pause > 0) p.pause -= dt;
      else {
        const pos = this.pedPos(p);
        // с тротуара не выходим под колёса
        const onCurb = Math.abs(p.t) > 5.3;
        if (!(onCurb && Math.hypot(pos.x - player.x, pos.z - player.z) < 9)) p.t += p.dir * dt * 1.9;
        if (Math.abs(p.t) > 5.6) {
          p.t = Math.sign(p.t) * 5.6;
          p.dir = -p.dir;
          p.pause = 3 + Math.random() * 8;
        }
      }
      const pos = this.pedPos(p);
      const walking = p.pause <= 0;
      p.mesh.position.set(pos.x, ROAD_Y + (walking ? Math.abs(Math.sin(time * 9)) * 0.15 : 0) + (p.scare > 2 ? (p.scare - 2) * 2 : 0), pos.z);
      p.mesh.rotation.y = p.horizontalRoad ? (p.dir > 0 ? 0 : Math.PI) : (p.dir * Math.PI) / 2;
    }

    for (const c of this.cars) {
      c.ghost = Math.max(0, c.ghost - dt);
      c.stun = Math.max(0, c.stun - dt);
      let target = c.turning ? c.cruise * 0.7 : c.cruise;
      const fx = Math.sin(c.heading);
      const fz = Math.cos(c.heading);
      let blocked = false;
      const check = (o: Obstacle, reach: number) => {
        const dx = o.x - c.x;
        const dz = o.z - c.z;
        const ahead = dx * fx + dz * fz;
        const side = Math.abs(dx * fz - dz * fx);
        if (ahead > 0.5 && ahead < reach && side < 2) {
          target = Math.min(target, ahead < 6.5 ? 0 : (ahead - 6.5) * 2);
          blocked = true;
        }
      };
      if (c.ghost <= 0) {
        check(player, 13);
        for (const o of this.cars) if (o !== c) check(o, 11);
        for (const p of this.peds) if (Math.abs(p.t) < 5) check(this.pedPos(p), 11);
      }
      const len = c.lens[c.lens.length - 1];
      if (!c.turning && hasLight(c.to[0], c.to[1])) {
        const state = lightState(time, c.to[0], c.to[1], c.to[0] !== c.from[0]);
        const left = len - c.d - 2.5;
        if (state !== "g" && left > -0.8 && left < 10 && !(state === "y" && left < 3)) target = Math.min(target, Math.max(0, left * 1.5));
      }
      if (blocked && c.speed < 0.5) {
        c.wait += dt;
        if (c.wait > 6) {
          c.ghost = 2.5;
          c.wait = 0;
        }
      } else c.wait = 0;
      if (c.stun > 0) target = 0;
      c.speed += Math.max(-18 * dt, Math.min(5 * dt, target - c.speed));
      c.d += Math.max(0, c.speed) * dt;
      if (c.d >= len) {
        const extra = c.d - len;
        if (c.turning) this.setStraight(c);
        else this.setTurn(c);
        c.d = extra;
      }
      this.sample(c);
      c.mesh.group.position.set(c.x, ROAD_Y, c.z);
      c.mesh.group.rotation.y = c.heading;
      for (const w of c.mesh.wheels) w.rotation.x += (c.speed * dt) / 0.33;
    }
  }
}
