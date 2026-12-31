// Жизнь на крышах: темы для плоских крыш центра и анимации на крышах с трамплинами.
import * as THREE from "three";
import { NO_TEX } from "./assets";
import { rgb, type Builder } from "./builder";
import { lam, lit, part } from "./vehicles";

const LIT = NO_TEX + 64;
type R = () => number;
type Theme = (b: Builder, x: number, y: number, z: number, hw: number, hd: number, r: R) => void;

const person = (b: Builder, x: number, y: number, z: number, c: number) => {
  b.box(x, y, z, 0.3, 0.5, 0.2, rgb(0x2d3748));
  b.box(x, y + 0.5, z, 0.45, 0.6, 0.28, rgb(c));
  b.box(x, y + 1.1, z, 0.32, 0.32, 0.32, rgb(0xe8b48c));
};

const THEMES: Theme[] = [
  // бассейн с шезлонгами
  (b, x, y, z, w, d) => {
    b.box(x - w * 0.15, y, z, w * 1.3, 0.3, d * 1.2, rgb(0xf1f5f9));
    b.box(x - w * 0.15, y + 0.25, z, w * 1.1, 0.08, d, rgb(0x22c1e8));
    for (let i = -1; i <= 1; i++) b.box(x + w * 0.75, y, z + i * d * 0.55, w * 0.35, 0.25, 0.5, rgb([0xf97316, 0xf8fafc, 0xec4899][i + 1]));
    person(b, x - w * 0.3, y - 0.3, z, 0xe8b48c);
  },
  // огород и теплица
  (b, x, y, z, w, d, r) => {
    for (let i = -w * 0.8; i <= 0; i += 0.9)
      for (let j = -d * 0.7; j <= d * 0.7; j += 0.8) {
        b.box(x + i, y, z + j, 0.75, 0.25, 0.65, rgb(0x6b4a32));
        b.box(x + i, y + 0.25, z + j, 0.4, 0.25 + r() * 0.4, 0.4, rgb(r() < 0.2 ? 0xef4444 : 0x3f9e3a));
      }
    b.box(x + w * 0.5, y, z, w * 0.7, 1.2, d * 1.2, rgb(0xbfe8e0));
    b.cone(x + w * 0.5, y + 1.2, z, w * 0.5, 0.8, 4, rgb(0xd8f3ee));
  },
  // солнечная станция
  (b, x, y, z, w, d) => {
    for (let i = -w * 0.7; i <= w * 0.7; i += 1.5)
      for (let j = -d * 0.6; j <= d * 0.6; j += 1.6) {
        b.box(x + i, y, z + j, 0.12, 0.5, 0.12, rgb(0x94a3b8));
        b.box(x + i, y + 0.45, z + j, 1.3, 0.1, 1.1, rgb(0x1e3a8a));
      }
  },
  // водонапорный бак и лестница
  (b, x, y, z, w, d) => {
    for (const a of [-0.7, 0.7]) for (const c of [-0.7, 0.7]) b.box(x + a, y, z + c, 0.16, 1.4, 0.16, rgb(0x334155));
    b.box(x, y + 1.3, z, 2.1, 2, 2.1, rgb(0x8b5e3c));
    b.cone(x, y + 3.3, z, 1.7, 1, 8, rgb(0x7f1d1d));
    b.box(x + w * 0.65, y, z - d * 0.3, 1.3, 0.8, 1, rgb(0xcbd5e1));
  },
  // вертолётная площадка
  (b, x, y, z, w, d) => {
    const s = Math.min(w, d) * 0.85;
    b.box(x, y, z, s * 2, 0.08, s * 2, rgb(0x3a404a));
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2;
      b.box(x + Math.cos(a) * s * 0.85, y + 0.08, z + Math.sin(a) * s * 0.85, 0.35, 0.05, 0.35, rgb(0xfacc15));
    }
    for (const o of [-0.35, 0.35]) b.box(x + o * s, y + 0.08, z, 0.18, 0.05, s, rgb(0xf8fafc));
    b.box(x, y + 0.08, z, s * 0.7, 0.05, 0.18, rgb(0xf8fafc));
  },
  // летнее кафе с гирляндой
  (b, x, y, z, w, d) => {
    for (const [a, c, col] of [[-0.6, -0.5, 0xef4444], [0.5, -0.3, 0x0ea5e9], [-0.1, 0.55, 0x22c55e]]) {
      b.box(x + a * w, y, z + c * d, 0.1, 1.6, 0.1, rgb(0x94a3b8));
      b.cone(x + a * w, y + 1.5, z + c * d, 1, 0.55, 8, rgb(col), rgb(0xffffff));
      b.box(x + a * w, y + 0.7, z + c * d, 0.9, 0.08, 0.9, rgb(0x92400e));
      person(b, x + a * w + 0.7, y, z + c * d, 0x8b5cf6);
    }
    for (let k = -w; k <= w; k += 0.8) b.box(x + k, y + 2.2 + Math.sin(k * 2) * 0.15, z + d * 0.85, 0.2, 0.2, 0.2, rgb(k % 1.6 ? 0xfde047 : 0xfb7185), LIT);
  },
  // голубятня и бельё
  (b, x, y, z, w, d, r) => {
    b.box(x - w * 0.5, y, z - d * 0.3, 1.6, 1.4, 1.2, rgb(0x2563eb));
    b.cone(x - w * 0.5, y + 1.4, z - d * 0.3, 1.3, 0.6, 4, rgb(0x7f1d1d));
    for (let i = 0; i < 7; i++) b.box(x - w * 0.5 + r() * 2 - 1, y, z + r() * 1.4, 0.2, 0.2, 0.3, rgb(0xd1d5db));
    for (const a of [-0.1, 0.8]) b.box(x + a * w, y, z + d * 0.4, 0.1, 1.7, 0.1, rgb(0x475569));
    for (let k = 0; k < 5; k++) b.box(x - 0.1 * w + k * w * 0.2, y + 0.9, z + d * 0.4, w * 0.15, 0.7, 0.05, rgb([0xf43f5e, 0x38bdf8, 0xf8fafc, 0xfacc15, 0x10b981][k]));
  },
  // баскетбольная коробка
  (b, x, y, z, w, d) => {
    b.box(x, y, z, w * 1.7, 0.08, d * 1.5, rgb(0xc2673a));
    b.box(x, y + 0.08, z, 0.1, 0.03, d * 1.5, rgb(0xf8fafc));
    for (const s of [-1, 1]) {
      b.box(x + s * w * 0.75, y, z, 0.14, 1.9, 0.14, rgb(0x334155));
      b.box(x + s * w * 0.72, y + 1.6, z, 0.1, 0.7, 1, rgb(0xf8fafc));
      for (let k = -d * 0.75; k <= d * 0.75; k += 0.9) b.box(x + s * w * 0.88, y, z + k, 0.06, 1.3, 0.06, rgb(0x94a3b8));
    }
    person(b, x - 0.8, y, z + 0.3, 0xef4444);
    person(b, x + 0.9, y, z - 0.4, 0x3b82f6);
  },
  // большой рекламный щит
  (b, x, y, z, w, _d, r) => {
    for (const s of [-0.6, 0.6]) b.box(x + s * w, y, z, 0.16, 1.4, 0.16, rgb(0x334155));
    b.box(x, y + 1.2, z, w * 1.7, 1.9, 0.18, rgb(0x14161a));
    const c = [0xf8fafc, 0xfacc15, 0x38bdf8][Math.floor(r() * 3)];
    for (let k = 0; k < 4; k++) b.box(x - w * 0.55 + k * w * 0.36, y + 1.6, z + 0.11, w * 0.24, 0.5 + (k % 2) * 0.5, 0.05, rgb(c), LIT);
  },
  // обсерватория энтузиаста
  (b, x, y, z, w, d) => {
    b.box(x - w * 0.35, y, z, 2.2, 1.2, 2.2, rgb(0xe5e7eb));
    for (let k = 0; k < 4; k++) b.box(x - w * 0.35, y + 1.2 + k * 0.3, z, 2.1 - k * 0.45, 0.32, 2.1 - k * 0.45, rgb(0x9ca3af));
    b.box(x + w * 0.5, y, z + d * 0.3, 0.1, 1, 0.1, rgb(0x475569));
    b.box(x + w * 0.5, y + 0.95, z + d * 0.3, 0.35, 0.35, 1.4, rgb(0x1f2937));
    person(b, x + w * 0.5 + 0.6, y, z + d * 0.3, 0x14b8a6);
  },
];

/** обставить плоскую крышу случайной темой */
export function decorateRoof(b: Builder, x: number, y: number, z: number, width: number, depth: number, rand: R) {
  const hw = Math.min(3.2, width / 2 - 0.9);
  const hd = Math.min(2.8, depth / 2 - 0.9);
  if (hw < 1.4 || hd < 1.4) return;
  THEMES[Math.floor(rand() * THEMES.length)](b, x, y, z, hw, hd, rand);
}

/**
 * Живые детали на крышах с трамплинами. Всё стоит в кромке у парапета
 * или висит над головой, поэтому не мешает ехать.
 */
export function liveRoofs(Y: number): { group: THREE.Group; update: (t: number) => void } {
  const group = new THREE.Group();
  const anim: ((t: number) => void)[] = [];
  const add = <T extends THREE.Object3D>(o: T) => (group.add(o), o);
  const dancer = (x: number, z: number, c: number, i: number) => {
    const g = add(new THREE.Group());
    part(g, lam(0x2d3748), 0, 0.25, 0, 0.3, 0.5, 0.2);
    part(g, lam(c), 0, 0.82, 0, 0.45, 0.62, 0.3);
    part(g, lam(0xe8b48c), 0, 1.3, 0, 0.32, 0.32, 0.32);
    anim.push((t) => {
      g.position.set(x, Y + Math.abs(Math.sin(t * 5 + i)) * 0.3, z);
      g.rotation.y = Math.sin(t * 2 + i) * 1.4;
    });
  };
  // A «Вертодром»: ветроуказатель и огни посадки
  part(group, lam(0x94a3b8), 46.2, Y + 1.8, -134, 0.12, 3.6, 0.12);
  const sock = add(new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.2, 8, 1, true).rotateZ(Math.PI / 2), lam(0xf97316)));
  anim.push((t) => {
    sock.position.set(45.1, Y + 3.4 + Math.sin(t * 4) * 0.12, -134);
    sock.rotation.y = Math.sin(t * 0.7) * 0.6;
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const lamp = add(part(group, lit(0x4ade80), 26 + Math.cos(a) * 8.2, Y + 0.1, -164 + Math.sin(a) * 6.4, 0.3, 0.3, 0.3));
    anim.push((t) => (lamp.visible = (Math.floor(t * 6) + i) % 4 !== 0));
  }
  // B «Сад»: пруд с мостиком, бабочки, садовники
  part(group, lam(0x2f86b5), 116.8, Y, -162, 1.5, 0.1, 10);
  part(group, lam(0x9a6b4a), 116.8, Y + 0.2, -162, 1.8, 0.18, 1.4);
  for (let i = 0; i < 16; i++) {
    const wing = add(part(group, lit([0xf9a8d4, 0xfde047, 0xffffff, 0x93c5fd][i % 4]), 0, 0, 0, 0.3, 0.04, 0.18));
    anim.push((t) => {
      wing.position.set(92 + Math.sin(t * 0.4 + i * 2.4) * 22, Y + 2.6 + Math.sin(t * 3 + i) * 0.5, -152 + Math.cos(t * 0.3 + i * 1.7) * 17);
      wing.scale.x = 0.08 + Math.abs(Math.sin(t * 14 + i)) * 0.3;
    });
  }
  dancer(66.2, -150, 0x16a34a, 1);
  dancer(66.2, -141, 0xf97316, 2);
  // C «Бассейн»: диджей, танцпол и надувные круги
  part(group, lam(0x14161a), 117.6, Y + 0.6, -94, 1.2, 1.2, 3);
  for (let i = 0; i < 12; i++) {
    const tile = add(part(group, lit(0x222222), 66.3 + (i % 2) * 0.9, Y + 0.02, -106 + Math.floor(i / 2) * 1.1, 0.85, 0.06, 1.05)) as THREE.Mesh;
    const m = new THREE.MeshBasicMaterial();
    tile.material = m;
    anim.push((t) => m.color.setHSL(((Math.floor(t * 2) + i * 3) % 12) / 12, 0.75, 0.55));
  }
  [0, 1, 2, 3, 4].forEach((i) => dancer(68 + i * 2.4, -113.6, [0xec4899, 0x22d3ee, 0xa78bfa, 0xfacc15, 0x34d399][i], i));
  for (let i = 0; i < 3; i++) {
    const ringFloat = add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.2, 8, 16).rotateX(Math.PI / 2), lam([0xf472b6, 0xfacc15, 0xf8fafc][i])));
    anim.push((t) => ringFloat.position.set(90 + Math.cos(t * 0.3 + i * 2) * (3 + i * 0.8), Y + 0.45, -108 + Math.sin(t * 0.3 + i * 2) * 2.2));
  }
  // D «Антенны»: тарелки и дроны-доставщики
  for (const x of [-52, -46, -40]) {
    const dish = add(new THREE.Group());
    part(dish, lam(0x475569), 0, 0.5, 0, 0.16, 1, 0.16);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 8, 0, Math.PI * 2, 0, 0.9), lam(0xe2e8f0));
    bowl.rotation.x = Math.PI - 0.7;
    bowl.position.y = 1.8;
    dish.add(bowl);
    dish.position.set(x, Y, -114);
    anim.push((t) => (dish.rotation.y = Math.sin(t * 0.3 + x) * 1.5));
  }
  for (let i = 0; i < 4; i++) {
    const drone = add(new THREE.Group());
    part(drone, lam(0x2b2f36), 0, 0, 0, 0.7, 0.22, 0.7);
    part(drone, lam(0xfacc15), 0, -0.35, 0, 0.45, 0.4, 0.45);
    const rotors = [-0.55, 0.55].flatMap((x) => [-0.55, 0.55].map((z) => part(drone, lam(0x111318), x, 0.18, z, 0.7, 0.04, 0.09)));
    anim.push((t) => {
      drone.position.set(-32 + Math.sin(t * 0.22 + i * 1.6) * 34, Y + 6 + i + Math.sin(t + i) * 0.5, -108 + Math.cos(t * 0.31 + i * 2.2) * 22);
      rotors.forEach((r) => (r.rotation.y = t * 30));
    });
  }
  // E «Лофт»: кинопоказ под открытым небом
  part(group, lam(0x14161a), -24.4, Y + 2, -152, 0.25, 3.2, 6.4);
  const screenMat = new THREE.MeshBasicMaterial();
  add(part(group, screenMat, -24.2, Y + 2, -152, 0.06, 2.8, 6));
  anim.push((t) => screenMat.color.setHSL((Math.floor(t / 1.8) * 0.23) % 1, 0.35, 0.6 + Math.sin(t * 11) * 0.05));
  for (let i = 0; i < 4; i++) dancer(-9.6, -156 + i * 2, [0x64748b, 0xef4444, 0x3b82f6, 0x10b981][i], i * 0.1);
  return { group, update: (t) => anim.forEach((f) => f(t)) };
}
