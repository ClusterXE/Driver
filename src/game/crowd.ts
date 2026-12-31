// Толпа: все люди рисуются несколькими InstancedMesh.
import * as THREE from "three";
import { height, isRoad, lightState, pushOffRoad, type V2 } from "./map";

export type Pose = "walk" | "run" | "stand" | "dance" | "sit" | "wave" | "work" | "cross";

export interface Person {
  x: number;
  z: number;
  h: number;
  lift: number;
  pose: Pose;
  color: number;
  scale: number;
  speed: number;
  phase: number;
  /** маршрут туда-обратно (или по кругу) */
  path?: V2[];
  loop?: boolean;
  /** пройти маршрут один раз и остановиться */
  once?: boolean;
  seg: number;
  dir: 1 | -1;
  wait: number;
  scare: number;
  sign?: number;
  /** пешеходный переход: состояние светофора */
  signal?: { node: number; alongX: boolean };
  dog?: boolean;
  hidden?: boolean;
  /** ушёл спать: не рисуется и не сталкивается */
  asleep?: boolean;
  /** клиент такси: ему можно подойти к машине по проезжей части */
  free?: boolean;
}

const MAX = 800;
const SKIN = [0xf1c7a3, 0xd9a07a, 0xa9714b, 0xffdbb8];
export const CLOTHES = [0x3b82f6, 0xec4899, 0x10b981, 0x8b5cf6, 0xf97316, 0x64748b, 0xef4444, 0x14b8a6, 0xeab308, 0xe2e8f0, 0x1f2937];
const pickColor = () => CLOTHES[Math.floor(Math.random() * CLOTHES.length)];

export function person(x: number, z: number, o: Partial<Person> = {}): Person {
  return {
    x, z, h: Math.random() * 6.28, lift: 0, pose: "stand", color: pickColor(), scale: 0.9 + Math.random() * 0.18,
    speed: 1.3 + Math.random() * 0.8, phase: Math.random() * 10, seg: 1, dir: 1, wait: 0, scare: 0, ...o,
  };
}

export class Crowd {
  people: Person[] = [];
  private torso: THREE.InstancedMesh;
  private head: THREE.InstancedMesh;
  private legs: THREE.InstancedMesh;
  private umbrella: THREE.InstancedMesh;
  private signs: THREE.InstancedMesh;
  private dogs: THREE.InstancedMesh;
  private d = new THREE.Object3D();
  private c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const mk = (geo: THREE.BufferGeometry, n: number, shadow = false) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), n);
      m.frustumCulled = false;
      m.castShadow = shadow;
      m.setColorAt(0, this.c.set(0xffffff));
      m.count = 0;
      scene.add(m);
      return m;
    };
    this.torso = mk(new THREE.BoxGeometry(0.58, 0.75, 0.36).translate(0, 1.08, 0), MAX, true);
    this.head = mk(new THREE.IcosahedronGeometry(0.25, 1).translate(0, 1.72, 0), MAX, true);
    this.legs = mk(new THREE.BoxGeometry(0.2, 0.72, 0.22).translate(0, -0.36, 0), MAX * 2);
    this.umbrella = mk(new THREE.ConeGeometry(0.75, 0.35, 8).translate(0, 2.35, 0), MAX, true);
    this.signs = mk(new THREE.BoxGeometry(0.9, 0.55, 0.06).translate(0, 2.4, 0.2), 60);
    this.dogs = mk(new THREE.BoxGeometry(0.28, 0.34, 0.66).translate(0.75, 0.32, 0.4), 40, true);
  }

  add(...p: Person[]) {
    this.people.push(...p);
  }

  remove(list: Person[]) {
    const set = new Set(list);
    this.people = this.people.filter((p) => !set.has(p));
  }

  update(dt: number, time: number, focus: THREE.Vector3, rain: boolean, player: { x: number; z: number; h: number; speed: number }, night = 0) {
    let n = 0;
    let legs = 0;
    let um = 0;
    let sg = 0;
    let dg = 0;
    for (const p of this.people) {
      p.asleep = !p.free && (p.phase * 7.31) % 1 < night * 0.72;
      p.scare = Math.max(0, p.scare - dt);
      p.wait = Math.max(0, p.wait - dt);
      let moving = false;
      const guarded = p.pose !== "cross" && !p.free;
      // кто оказался на проезжей части (отпрыгнул от машины) — сразу уходит на тротуар
      if (guarded && p.scare < 1.5 && isRoad(p.x, p.z)) {
        const safe = pushOffRoad({ x: p.x, z: p.z });
        const dx = safe.x - p.x;
        const dz = safe.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05) {
          const step = Math.min(d, 4 * dt);
          p.x += (dx / d) * step;
          p.z += (dz / d) * step;
          p.h = Math.atan2(dx, dz);
          moving = true;
        }
      } else if (p.path && p.wait <= 0) {
        const target = p.path[p.seg];
        const dx = target.x - p.x;
        const dz = target.z - p.z;
        const dist = Math.hypot(dx, dz);
        let go = true;
        let hurry = 1;
        if (p.pose === "cross") {
          // на переход выходим только на зелёный для пешехода и если машина игрока не летит рядом
          const atEdge = Math.hypot(p.path[1 - p.seg].x - p.x, p.path[1 - p.seg].z - p.z) < 0.5;
          if (atEdge && p.signal) {
            const l = lightState(time, p.signal.node, p.signal.alongX);
            go = l.s === "r" && l.since < 6;
          }
          if (atEdge && Math.hypot(player.x - p.x, player.z - p.z) < 10 + Math.abs(player.speed) * 2.5) go = false;
          // уже на переходе: пропускают подъезжающее такси или перебегают
          if (!atEdge && Math.abs(player.speed) > 2) {
            const rx = p.x - player.x;
            const rz = p.z - player.z;
            const ahead = rx * Math.sin(player.h) + rz * Math.cos(player.h);
            const side = Math.abs(rx * Math.cos(player.h) - rz * Math.sin(player.h));
            if (ahead > 0 && ahead < 5 + Math.abs(player.speed) * 1.4) {
              if (side > 1.8) go = false;
              else hurry = 3;
            }
          }
        }
        if (go) {
          const sp = (p.pose === "run" ? 3.4 : p.speed) * (rain ? 1.3 : 1) * (p.scare > 0 ? 2 : 1) * hurry;
          if (dist <= sp * dt) {
            p.x = target.x;
            p.z = target.z;
            if (p.once && p.seg === p.path.length - 1) p.path = undefined;
            else if (p.loop) p.seg = (p.seg + 1) % p.path.length;
            else {
              if (p.seg + p.dir >= p.path.length || p.seg + p.dir < 0) {
                p.dir = -p.dir as 1 | -1;
                p.wait = p.pose === "cross" ? 4 + Math.random() * 14 : Math.random() * 2;
              }
              p.seg += p.dir;
            }
          } else if (guarded && isRoad(p.x + (dx / dist) * 0.7, p.z + (dz / dist) * 0.7)) {
            // впереди дорога вне перехода — разворачиваемся
            if (p.loop) p.seg = (p.seg + 1) % p.path.length;
            else {
              p.dir = -p.dir as 1 | -1;
              p.seg = Math.max(0, Math.min(p.path.length - 1, p.seg + p.dir));
            }
            p.wait = 0.4 + Math.random();
          } else {
            p.x += (dx / dist) * sp * dt;
            p.z += (dz / dist) * sp * dt;
            p.h = Math.atan2(dx, dz);
          }
          moving = true;
        }
      }
      if (p.hidden || p.asleep || Math.abs(p.x - focus.x) + Math.abs(p.z - focus.z) > 130) continue;
      if (n >= MAX) break;
      const t = time * (p.pose === "run" ? 11 : 7) + p.phase;
      let y = height(p.x, p.z) + 0.12 + p.lift;
      let h = p.h;
      let swing = moving ? Math.sin(t) * (p.pose === "run" ? 0.9 : 0.55) : 0;
      if (moving) y += Math.abs(Math.sin(t)) * 0.07;
      if (p.pose === "dance") {
        y += Math.abs(Math.sin(time * 5 + p.phase)) * 0.3;
        h += Math.sin(time * 2.5 + p.phase) * 0.9;
        swing = Math.sin(time * 5 + p.phase) * 0.35;
      } else if (p.pose === "wave") y += Math.max(0, Math.sin(time * 6 + p.phase)) * 0.25;
      else if (p.pose === "work") h += Math.sin(time * 3 + p.phase) * 0.35;
      if (p.scare > 1.6) y += (p.scare - 1.6) * 1.4;
      const sit = p.pose === "sit";
      if (sit) y -= 0.35;
      const d = this.d;
      d.position.set(p.x, y, p.z);
      d.rotation.set(0, h, 0, "YXZ");
      d.scale.setScalar(p.scale);
      d.updateMatrix();
      this.torso.setMatrixAt(n, d.matrix);
      this.head.setMatrixAt(n, d.matrix);
      this.torso.setColorAt(n, this.c.set(p.color));
      this.head.setColorAt(n, this.c.set(SKIN[Math.floor(p.phase) % SKIN.length]));
      n++;
      if (rain && !sit && p.pose !== "dance" && p.pose !== "run" && p.phase % 3 > 0.8 && p.sign === undefined) {
        this.umbrella.setMatrixAt(um, d.matrix);
        this.umbrella.setColorAt(um++, this.c.set(CLOTHES[Math.floor(p.phase * 3) % CLOTHES.length]));
      }
      if (p.sign !== undefined && sg < 60) {
        this.signs.setMatrixAt(sg, d.matrix);
        this.signs.setColorAt(sg++, this.c.set(p.sign));
      }
      if (p.dog && dg < 40) {
        this.dogs.setMatrixAt(dg, d.matrix);
        this.dogs.setColorAt(dg++, this.c.set(p.phase > 5 ? 0x8a5a33 : 0xd8c3a0));
      }
      const co = Math.cos(h);
      const si = Math.sin(h);
      for (const s of [-1, 1]) {
        d.position.set(p.x + co * s * 0.16 * p.scale, y + 0.72 * p.scale, p.z - si * s * 0.16 * p.scale);
        d.rotation.set(sit ? -1.45 : swing * s, h, 0, "YXZ");
        d.updateMatrix();
        this.legs.setMatrixAt(legs, d.matrix);
        this.legs.setColorAt(legs++, this.c.set(0x2d3748));
      }
    }
    for (const [m, count] of [[this.torso, n], [this.head, n], [this.legs, legs], [this.umbrella, um], [this.signs, sg], [this.dogs, dg]] as const) {
      m.count = count;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
