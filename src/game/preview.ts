// 3D-объекты для карточек магазина: один общий WebGL-рендерер рисует все превью.
import * as THREE from "three";
import { buildCar, cityMaterial, uniforms } from "./assets";
import { CARS } from "./economy";

const mats = new Map<number, THREE.MeshLambertMaterial>();
const lam = (c: number) => mats.get(c) ?? mats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c)!;
let carMat: THREE.Material | null = null;

function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, c: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, lam(c));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
const box = (g: THREE.Object3D, c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => mesh(g, new THREE.BoxGeometry(sx, sy, sz), c, x, y, z);
const cyl = (g: THREE.Object3D, c: number, x: number, y: number, z: number, r: number, h: number) => mesh(g, new THREE.CylinderGeometry(r, r, h, 20), c, x, y, z);

/** Объект растёт вместе с уровнем (level 1..3 — то, что будет после покупки) */
function build(kind: string, level: number, spin: ((t: number) => void)[]): THREE.Group {
  const g = new THREE.Group();
  const car = CARS.find((c) => c.id === kind);
  if (car) {
    g.add(buildCar(car.model, (carMat ??= cityMaterial())).group);
    return g;
  }
  switch (kind) {
    case "engine":
      box(g, 0x64748b, 0, 0.8, 0, 2.6, 1.3, 1.6);
      box(g, 0x334155, 0, 0.05, 0, 2.2, 0.4, 1.4);
      for (let k = 0; k <= level; k++) {
        cyl(g, 0xef4444, -0.9 + k * 0.6, 1.75, 0, 0.24, 0.7);
        cyl(g, 0xcbd5e1, -0.9 + k * 0.6, 1.3, 0.95, 0.12, 0.6).rotation.x = 1.2;
      }
      {
        const pulley = cyl(g, 0xfacc15, 1.45, 0.8, 0, 0.55, 0.25);
        pulley.rotation.z = Math.PI / 2;
        box(pulley, 0x1f2937, 0, 0.14, 0, 0.9, 0.05, 0.15);
        spin.push((t) => (pulley.rotation.x = t * 5));
      }
      break;
    case "brakes": {
      const disc = new THREE.Group();
      disc.position.y = 1.4;
      g.add(disc);
      cyl(disc, 0xcbd5e1, 0, 0, 0, 1.1 + level * 0.15, 0.25).rotation.x = Math.PI / 2;
      cyl(disc, 0x475569, 0, 0, 0, 0.45, 0.5).rotation.x = Math.PI / 2;
      for (let k = 0; k < 8; k++) cyl(disc, 0x334155, Math.cos(k * 0.785) * 0.8, Math.sin(k * 0.785) * 0.8, 0, 0.12, 0.3).rotation.x = Math.PI / 2;
      box(g, 0xdc2626, 1 + level * 0.1, 1.9, 0, 0.6, 1.1, 0.6);
      spin.push((t) => (disc.rotation.z = -t * 3));
      break;
    }
    case "suspension":
      for (let k = 0; k < 6; k++) mesh(g, new THREE.TorusGeometry(0.5, 0.09 + level * 0.02, 8, 20), [0xeab308, 0xf97316, 0xef4444][level - 1], 0.9, 0.4 + k * 0.33, 0).rotation.x = Math.PI / 2 + 0.15;
      cyl(g, 0x94a3b8, 0.9, 1.3, 0, 0.18, 2.5);
      mesh(g, new THREE.TorusGeometry(0.75, 0.32, 10, 24), 0x1f2937, -0.8, 1, 0).rotation.y = 0.4;
      break;
    case "tank":
      cyl(g, 0x16a34a, 0, 1.1, 0, 0.9, 2.2);
      cyl(g, 0xfacc15, 0, 1.1, 0, 0.92, 0.35);
      cyl(g, 0x1f2937, 0.4, 2.35, 0, 0.2, 0.3);
      for (let k = 0; k < level; k++) mesh(g, new THREE.SphereGeometry(0.4, 8, 6), 0x4ade80, -1.3 + k * 0.2, 0.5 + k * 0.7, 0.6).scale.set(1, 0.3, 0.6);
      break;
    case "climate": {
      box(g, 0xf1f5f9, 0, 1.3, 0, 2.8, 1.8, 0.9);
      const fan = new THREE.Group();
      fan.position.set(-0.4, 1.3, 0.5);
      g.add(fan);
      for (let k = 0; k < 2 + level; k++) box(fan, 0x38bdf8, 0, 0, 0, 1.4, 0.22, 0.06).rotation.z = (k * Math.PI) / (2 + level);
      for (let k = 0; k < 4; k++) box(g, 0x94a3b8, 1.05, 0.8 + k * 0.32, 0.48, 0.45, 0.1, 0.05);
      spin.push((t) => (fan.rotation.z = t * 6));
      break;
    }
    case "audio":
      for (let k = 0; k < level; k++) {
        const x = (k - (level - 1) / 2) * 1.5;
        box(g, 0x1f2937, x, 1.2, 0, 1.3, 2.2, 0.9);
        const woofer = cyl(g, 0xf59e0b, x, 0.85, 0.48, 0.45, 0.1);
        woofer.rotation.x = Math.PI / 2;
        cyl(g, 0xe2e8f0, x, 1.75, 0.48, 0.2, 0.1).rotation.x = Math.PI / 2;
        spin.push((t) => woofer.scale.setScalar(1 + Math.max(0, Math.sin(t * 8 + k)) * 0.15));
      }
      break;
    case "dispatch": {
      box(g, 0x38bdf8, 0, 0.6 * level, 0, 2.4, 1.2 * level, 2);
      for (let k = 0; k < level; k++) box(g, 0xfef3c7, 0, 0.6 + k * 1.2, 1.02, 1.8, 0.5, 0.05);
      cyl(g, 0x475569, 0.6, 1.2 * level + 0.8, 0, 0.07, 1.6);
      const dish = mesh(g, new THREE.SphereGeometry(0.7, 16, 8, 0, 6.28, 0, 1.1), 0xf8fafc, -0.4, 1.2 * level + 0.8, 0);
      dish.rotation.x = 2.3;
      spin.push((t) => (dish.rotation.z = Math.sin(t) * 0.8));
      break;
    }
    case "wash":
      box(g, 0x94a3b8, 0, 0.05, 0, 3.4, 0.1, 3);
      for (const s of [-1.5, 1.5]) box(g, 0x2563eb, s, 1.2, 0, 0.35, 2.4, 0.5);
      box(g, 0x2563eb, 0, 2.5, 0, 3.4, 0.4, 0.6);
      for (let k = 0; k < level; k++) {
        const brush = cyl(g, [0xf472b6, 0x22d3ee, 0xfacc15][k], k === 2 ? 0 : k ? 1.05 : -1.05, k === 2 ? 2 : 1.1, 0, 0.32, k === 2 ? 2.2 : 1.8);
        if (k === 2) brush.rotation.z = Math.PI / 2;
        else spin.push((t) => (brush.rotation.y = t * 5));
      }
      box(g, 0xef4444, 0, 0.6, 0, 1.2, 0.6, 2);
      box(g, 0xbae6fd, 0, 1.05, -0.1, 1, 0.35, 1);
      break;
    case "service":
      box(g, 0x78716c, 0, 1.2, -1, 3.4, 2.4, 0.3);
      box(g, 0xea580c, 0, 2.6, -0.4, 3.8, 0.3, 1.8);
      for (let k = 0; k < level; k++) box(g, 0x334155, -1.1 + k * 1.1, 0.8, -0.82, 0.9, 1.6, 0.1);
      for (const s of [-0.9, 0.9]) box(g, 0xfacc15, s, 0.6, 0.8, 0.2, 1.2, 0.2);
      {
        const lift = new THREE.Group();
        box(lift, 0x3b82f6, 0, 1.2, 0.8, 1.6, 0.5, 1.1);
        box(lift, 0xbae6fd, 0, 1.6, 0.8, 0.9, 0.35, 0.9);
        g.add(lift);
        spin.push((t) => (lift.position.y = Math.sin(t * 1.5) * 0.3));
      }
      break;
    case "station":
      box(g, 0x94a3b8, 0, 0.05, 0, 3.6, 0.1, 2.4);
      for (const s of [-1.6, 1.6]) box(g, 0xe2e8f0, s, 1.3, -0.7, 0.2, 2.6, 0.2);
      box(g, 0xfacc15, 0, 2.75, 0, 4, 0.35, 2.4);
      for (let k = 0; k < level; k++) {
        const x = (k - (level - 1) / 2) * 1.1;
        box(g, 0xdc2626, x, 0.7, 0.2, 0.6, 1.3, 0.5);
        box(g, 0x0f172a, x, 1.05, 0.47, 0.4, 0.3, 0.05);
      }
      break;
    case "ads":
      for (const s of [-1, 1]) box(g, 0x475569, s, 0.8, 0, 0.2, 1.6, 0.2);
      box(g, 0x1e293b, 0, 2.3, 0, 2 + level * 0.6, 1.6, 0.2);
      box(g, 0xf59e0b, 0, 2.3, 0.12, 1.8 + level * 0.6, 1.4, 0.05);
      box(g, 0xffffff, 0, 2.55, 0.16, 1.4, 0.25, 0.04);
      box(g, 0x1f2937, 0, 2.05, 0.16, 1, 0.15, 0.04);
      for (let k = 0; k < level; k++) mesh(g, new THREE.SphereGeometry(0.16, 8, 6), 0xfef08a, (k - (level - 1) / 2) * 0.8, 3.3, 0.1);
      break;
    case "nitro": {
      for (let k = 0; k < level; k++) {
        const x = (k - (level - 1) / 2) * 0.9;
        cyl(g, 0x2563eb, x, 1.2, 0, 0.36, 2);
        mesh(g, new THREE.SphereGeometry(0.36, 16, 10), 0x2563eb, x, 2.2, 0);
        cyl(g, 0xcbd5e1, x, 2.65, 0, 0.12, 0.3);
        const flame = mesh(g, new THREE.ConeGeometry(0.25, 0.9, 10), 0xf97316, x, -0.3, 0);
        flame.rotation.x = Math.PI;
        spin.push((t) => (flame.scale.y = 0.8 + Math.sin(t * 20 + k) * 0.3));
      }
      break;
    }
    case "tires": {
      for (let k = 0; k < level; k++) {
        const wheel = new THREE.Group();
        wheel.position.set((k - (level - 1) / 2) * 1.7, 1, 0);
        mesh(wheel, new THREE.TorusGeometry(0.62, 0.3, 12, 24), 0x1f2937);
        cyl(wheel, [0xcbd5e1, 0xfacc15, 0xef4444][k], 0, 0, 0, 0.38, 0.3).rotation.x = Math.PI / 2;
        for (let i = 0; i < 4; i++) box(wheel, 0x475569, 0, 0, 0.17, 0.09, 0.7, 0.03).rotation.z = (i * Math.PI) / 4;
        g.add(wheel);
        spin.push((t) => (wheel.rotation.z = -t * 4));
      }
      break;
    }
    case "armor": {
      box(g, 0x475569, 0, 1.3, 0, 1.9, 1.7, 0.25);
      mesh(g, new THREE.ConeGeometry(0.95, 0.9, 4), 0x475569, 0, 0, 0).rotation.set(Math.PI, Math.PI / 4, 0);
      g.children[g.children.length - 1].scale.z = 0.19;
      for (let k = 0; k < level; k++) box(g, 0xfacc15, 0, 1.85 - k * 0.5, 0.15, 1.4, 0.22, 0.08);
      break;
    }
    case "cafe": {
      box(g, 0x92400e, 0, 0.7, 0, 2.6, 1.4, 1.6);
      for (let k = 0; k < 6; k++) box(g, k % 2 ? 0xffffff : 0x16a34a, -1.25 + k * 0.5, 2.3, 0.3, 0.5, 0.2, 2);
      for (const s of [-1.2, 1.2]) box(g, 0x78350f, s, 1.8, -0.6, 0.12, 1, 0.12);
      for (let k = 0; k < level; k++) {
        cyl(g, 0xf8fafc, -0.7 + k * 0.7, 1.65, 0.55, 0.22, 0.45);
        const steam = mesh(g, new THREE.SphereGeometry(0.1, 8, 6), 0xe2e8f0, -0.7 + k * 0.7, 2, 0.55);
        spin.push((t) => (steam.position.y = 1.95 + ((t + k * 0.3) % 1) * 0.5));
      }
      break;
    }
    case "airport": {
      box(g, 0x64748b, 0, 0.05, 0, 4, 0.1, 2.4);
      for (let k = 0; k < level; k++) {
        const plane = new THREE.Group();
        box(plane, 0xf8fafc, 0, 0, 0, 1.6, 0.3, 0.3);
        box(plane, 0xf8fafc, 0, 0, 0, 0.35, 0.08, 1.7);
        box(plane, 0xdc2626, -0.7, 0.3, 0, 0.2, 0.4, 0.08);
        plane.scale.setScalar(1 - k * 0.15);
        g.add(plane);
        spin.push((t) => plane.position.set(Math.cos(t + k * 2.1) * 1.2, 1.2 + k * 0.5, Math.sin(t + k * 2.1) * 0.8));
        spin.push((t) => (plane.rotation.y = -t - k * 2.1 - Math.PI / 2));
      }
      box(g, 0x38bdf8, 0, 0.6, 0, 0.6, 1.2, 0.6);
      break;
    }
    case "office":
      for (let k = 0; k < level; k++) {
        box(g, 0xf59e0b, 0, 0.55 + k * 1.1, 0, 2.6, 1, 2);
        for (const x of [-0.8, 0, 0.8]) box(g, 0x1e3a8a, x, 0.6 + k * 1.1, 1.02, 0.5, 0.5, 0.05);
        box(g, 0x78350f, 0, 1.08 + k * 1.1, 0, 2.8, 0.1, 2.2);
      }
      box(g, 0x1f2937, 0, level * 1.1 + 0.4, 0, 1.4, 0.5, 0.3);
      break;
    case "sign":
      box(g, 0xfacc15, 0, 0.5, 0, 2.6, 0.4, 1.6);
      box(g, 0x1f2937, 0, 1.2, 0, 1.4 + level * 0.4, 0.8 + level * 0.12, 0.7);
      for (let k = 0; k < level + 2; k++) box(g, k % 2 ? 0x1f2937 : 0xfacc15, -0.75 + k * 0.38, 1.2, 0.37, 0.36, 0.36, 0.04);
      break;
    case "interior":
      for (const s of [-0.75, 0.75]) {
        const c = [0x78350f, 0x57534e, 0x7f1d1d][level - 1];
        box(g, c, s, 0.6, 0.2, 1.2, 0.45, 1.3);
        box(g, c, s, 1.6, -0.4, 1.2, 1.8, 0.4);
        box(g, c, s, 2.75, -0.4, 0.7, 0.45, 0.35);
      }
      for (let k = 0; k < level; k++) cyl(g, 0x38bdf8, -0.15 + k * 0.15, 0.9, 0.6, 0.07, 0.4);
      break;
    case "charge":
      for (let k = 0; k < level; k++) {
        const x = (k - (level - 1) / 2) * 1.3;
        box(g, 0xf8fafc, x, 1.1, 0, 0.75, 2.2, 0.5);
        box(g, 0x22c55e, x, 1.65, 0.27, 0.5, 0.45, 0.04);
        mesh(g, new THREE.TorusGeometry(0.3, 0.05, 8, 16, Math.PI * 1.4), 0x1f2937, x + 0.45, 0.9, 0.1);
        box(g, 0x16a34a, x, 2.28, 0, 0.85, 0.16, 0.6);
      }
      box(g, 0x64748b, 0, 0.04, 0.2, 4.2, 0.08, 1.8);
      break;
    case "rent":
      box(g, 0x475569, 0, 0.05, 0, 4.4, 0.1, 3.2);
      for (let k = 0; k < level; k++) {
        const x = (k - (level - 1) / 2) * 1.4;
        const c = [0xef4444, 0x3b82f6, 0x22c55e][k];
        box(g, c, x, 0.55, 0.2, 1, 0.45, 2.1);
        box(g, 0xbae6fd, x, 0.95, 0.05, 0.85, 0.4, 1.1);
      }
      box(g, 0x64748b, -1.9, 1.3, -1.3, 0.12, 2.5, 0.12);
      box(g, 0xfacc15, -1.9, 2.6, -1.3, 1.2, 0.7, 0.15);
      break;
    case "school":
      box(g, 0x1d4ed8, 0, 0.7, -0.6, 3, 1.4, 1.2);
      mesh(g, new THREE.ConeGeometry(2.2, 0.9, 4), 0xdc2626, 0, 1.85, -0.6).rotation.y = Math.PI / 4;
      box(g, 0xfef3c7, 0, 0.45, 0.02, 0.6, 0.9, 0.05);
      for (let k = 0; k < level + 1; k++) mesh(g, new THREE.ConeGeometry(0.28, 0.75, 10), 0xf97316, -1.2 + k * 0.8, 0.4, 1.1);
      break;
    case "radio": {
      box(g, 0x334155, 0, 0.6, 0, 2.6, 1.2, 1.4);
      cyl(g, 0x94a3b8, 0, 1.2 + 0.5 * level, 0, 0.08, level + 0.4);
      for (let k = 0; k < level; k++) {
        const ring = mesh(g, new THREE.TorusGeometry(0.4 + k * 0.32, 0.05, 8, 24), 0xfbbf24, 0, 1.4 + level, 0);
        spin.push((t) => ring.scale.setScalar(1 + Math.sin(t * 4 - k) * 0.12));
      }
      for (const s of [-0.7, 0.7]) cyl(g, 0xf59e0b, s, 0.6, 0.72, 0.35, 0.06).rotation.x = Math.PI / 2;
      break;
    }
    case "parking": {
      box(g, 0x475569, 0, 0.05, 0, 4, 0.1, 3);
      for (let f = 1; f < level; f++) box(g, 0x94a3b8, -0.4, f * 0.9, -0.5, 3, 0.15, 1.8);
      for (let k = 0; k < level + 1; k++) box(g, [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b][k], -1.3 + k * 0.85, 0.4, 0.5, 0.6, 0.4, 1.1);
      box(g, 0x2563eb, 1.7, 1.2, 1, 0.8, 0.8, 0.15);
      box(g, 0x334155, 1.7, 0.45, 1, 0.12, 0.9, 0.12);
      break;
    }
    case "merch": {
      box(g, 0xfef3c7, 0, 0.7, 0, 1.6 + level * 0.4, 1.4, 1.4);
      for (let k = 0; k < 6; k++) box(g, k % 2 ? 0xffffff : 0xec4899, -0.9 + k * 0.36, 1.55, 0.8, 0.36, 0.12, 0.5);
      for (let k = 0; k < level; k++) {
        mesh(g, new THREE.IcosahedronGeometry(0.28, 1), 0xfacc15, -0.6 + k * 0.6, 1.95, 0);
        mesh(g, new THREE.IcosahedronGeometry(0.17, 1), 0xfacc15, -0.6 + k * 0.6, 2.32, 0.12);
      }
      break;
    }
    case "drone": {
      box(g, 0x334155, 0, 0.1, 0, 3, 0.2, 2);
      for (let k = 0; k < level; k++) {
        const d = new THREE.Group();
        box(d, 0x0ea5e9, 0, 0, 0, 0.6, 0.25, 0.6);
        box(d, 0xd97706, 0, -0.3, 0, 0.4, 0.35, 0.4);
        for (const sx of [-0.45, 0.45]) for (const sz of [-0.45, 0.45]) cyl(d, 0xe2e8f0, sx, 0.2, sz, 0.26, 0.04);
        d.position.set((k - (level - 1) / 2) * 1.3, 1.4 + (k % 2) * 0.5, 0);
        g.add(d);
        spin.push((t) => (d.position.y = 1.4 + (k % 2) * 0.5 + Math.sin(t * 3 + k) * 0.15));
      }
      break;
    }
    case "hotel":
    case "tower": {
      const floors = kind === "tower" ? 2 + level * 2 : 1 + level;
      const w = kind === "tower" ? 1.5 : 2.6;
      for (let f = 0; f < floors; f++) {
        box(g, kind === "tower" ? 0x38bdf8 : 0xf9a8d4, 0, 0.3 + f * 0.6, 0, w, 0.46, 1.4);
        box(g, 0xf8fafc, 0, 0.58 + f * 0.6, 0, w + 0.15, 0.1, 1.55);
      }
      box(g, 0xfacc15, 0, floors * 0.6 + 0.35, 0, 0.9, 0.35, 0.3);
      if (kind === "tower") cyl(g, 0xe2e8f0, 0, floors * 0.6 + 1, 0, 0.05, 1.1);
      break;
    }
    case "downtown":
    case "oldtown":
    case "suburb":
    case "industrial":
    case "waterfront":
    case "country": {
      // кусочек района и стоянка с шашечками
      box(g, 0x475569, 0, 0.05, 0.4, 4.4, 0.1, 3.4);
      if (kind === "downtown") for (let k = 0; k < 3; k++) {
        const h = 1.4 + ((k + 1) % 3) * 0.8;
        box(g, [0x38bdf8, 0x818cf8, 0x2dd4bf][k], -1.3 + k * 1.3, h / 2, -0.9, 1, h, 0.9);
      }
      else if (kind === "oldtown") {
        box(g, 0xf1e7d0, -0.6, 0.8, -0.9, 2.2, 1.6, 1);
        box(g, 0xf1e7d0, 1.2, 1.4, -0.9, 0.9, 2.8, 0.9);
        mesh(g, new THREE.ConeGeometry(0.75, 1.1, 4), 0x166534, 1.2, 3.3, -0.9).rotation.y = Math.PI / 4;
      } else if (kind === "suburb") for (let k = 0; k < 3; k++) {
        box(g, [0xfde68a, 0xfbcfe8, 0xbfdbfe][k], -1.3 + k * 1.3, 0.55, -0.9, 0.95, 1, 0.9);
        mesh(g, new THREE.ConeGeometry(0.85, 0.7, 4), 0x9f3a2c, -1.3 + k * 1.3, 1.4, -0.9).rotation.y = Math.PI / 4;
      } else if (kind === "industrial") {
        box(g, 0x8d5f4c, -0.4, 0.7, -0.9, 2.6, 1.3, 1);
        for (const x of [1.3, 1.9]) cyl(g, 0x9a3412, x, 1.5, -0.9, 0.2, 2.9);
      } else if (kind === "waterfront") {
        box(g, 0x22a7d8, 0, 0.14, -0.9, 4.2, 0.1, 1.4);
        box(g, 0xf8fafc, 0.2, 0.5, -0.9, 2.2, 0.5, 0.8);
        box(g, 0xdc2626, -0.2, 1.05, -0.9, 0.9, 0.6, 0.6);
      } else {
        box(g, 0xd9c35a, 0, 0.14, -0.9, 4.2, 0.1, 1.4);
        box(g, 0xb91c1c, -0.8, 0.8, -0.9, 1.5, 1.2, 1);
        cyl(g, 0xcbd5e1, 1, 1.3, -0.9, 0.45, 2.3);
      }
      for (let k = 0; k < level; k++) {
        box(g, 0xfacc15, -1.3 + k * 1.3, 0.4, 1.1, 0.9, 0.38, 1.4);
        box(g, 0x1f2937, -1.3 + k * 1.3, 0.72, 1.05, 0.75, 0.3, 0.75);
      }
      break;
    }
    default: // водитель
      box(g, 0x2563eb, 0, 1.3, 0, 1, 1.2, 0.6);
      mesh(g, new THREE.IcosahedronGeometry(0.45, 1), 0xf1c7a3, 0, 2.35, 0);
      box(g, 0xfacc15, 0, 2.75, 0.05, 0.85, 0.25, 0.85);
      for (const s of [-0.25, 0.25]) box(g, 0x1f2937, s, 0.35, 0, 0.3, 0.75, 0.35);
      mesh(g, new THREE.TorusGeometry(0.42, 0.08, 8, 20), 0x0f172a, 0, 1.35, 0.55);
  }
  return g;
}

interface View {
  canvas: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  root: THREE.Group;
  spin: ((t: number) => void)[];
}

const W = 260;
const H = 150;
const views = new Set<View>();
let renderer: THREE.WebGLRenderer | null = null;
let raf = 0;
let last = 0;

function frame(now: number) {
  raf = views.size ? requestAnimationFrame(frame) : 0;
  if (!renderer || now - last < 33) return;
  last = now;
  const t = now / 1000;
  // в карточках нет снега, дождя и ночи
  const saved = [uniforms.uSnow.value, uniforms.uWet.value, uniforms.uNight.value];
  uniforms.uSnow.value = uniforms.uWet.value = uniforms.uNight.value = 0;
  for (const v of views) {
    // покачиваются, не поворачиваясь «изнанкой»
    v.root.rotation.y = -0.35 + Math.sin(t * 0.9) * 0.55;
    v.spin.forEach((f) => f(t));
    renderer.render(v.scene, v.camera);
    const g = v.canvas.getContext("2d")!;
    g.clearRect(0, 0, W, H);
    g.drawImage(renderer.domElement, 0, 0);
  }
  [uniforms.uSnow.value, uniforms.uWet.value, uniforms.uNight.value] = saved;
}

export function mountPreview(canvas: HTMLCanvasElement, kind: string, level: number) {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(W, H, false);
  }
  canvas.width = W;
  canvas.height = H;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(3, 6, 5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x475569, 1.6), sun);
  const spin: View["spin"] = [];
  const obj = build(kind, level, spin);
  const bounds = new THREE.Box3().setFromObject(obj);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  obj.position.sub(center);
  const root = new THREE.Group();
  root.add(obj);
  scene.add(root);
  const diag = Math.hypot(size.x, size.z);
  const half = Math.max((size.y * 0.87 + diag * 0.5) * 0.54, (diag * 0.55) / (W / H));
  const camera = new THREE.OrthographicCamera((-half * W) / H, (half * W) / H, half, -half, 0.1, 100);
  camera.position.set(0, 8, 14);
  camera.lookAt(0, 0, 0);
  const view: View = { canvas, scene, camera, root, spin };
  views.add(view);
  if (!raf) raf = requestAnimationFrame(frame);
  return () => {
    views.delete(view);
    scene.traverse((o) => {
      // геометрия машин общая с городом — её не трогаем
      const m = o as THREE.Mesh;
      if (m.isMesh && !CARS.some((c) => c.id === kind)) m.geometry.dispose();
    });
  };
}
