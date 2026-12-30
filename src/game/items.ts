// Настоящие предметы для сбора: монеты, посылки, кости, пицца и прочее.
// Никаких кристаллов и колец — каждый предмет узнаётся по форме и волнообразно вращается.
import * as THREE from "three";

export type ItemKind =
  | "coin" | "flag" | "parcel" | "trap" | "probe" | "bone" | "extinguisher" | "pizza" | "cartridge" | "batarang"
  | "plate" | "jar" | "book" | "receipt" | "paw" | "bulb" | "battery" | "hourglass" | "star" | "duck"
  | "balloon" | "gift" | "flower" | "cake" | "trophy" | "rocket" | "milk" | "tire" | "radar" | "fire"
  | "lotus" | "cone" | "map" | "suitcase" | "parking" | "leaf" | "bridge" | "pumpkin";

const cache = new Map<number, THREE.MeshLambertMaterial>();
const m = (c: number) => cache.get(c) ?? cache.set(c, new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.32) })).get(c)!;

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, c: number, x = 0, y = 0, z = 0) {
  const q = new THREE.Mesh(geo, m(c));
  q.position.set(x, y, z);
  q.castShadow = true;
  g.add(q);
  return q;
}
const box = (g: THREE.Object3D, c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => add(g, new THREE.BoxGeometry(sx, sy, sz), c, x, y, z);
const cyl = (g: THREE.Object3D, c: number, x: number, y: number, z: number, r: number, h: number, r2 = r, seg = 16) => add(g, new THREE.CylinderGeometry(r2, r, h, seg), c, x, y, z);
const ball = (g: THREE.Object3D, c: number, x: number, y: number, z: number, r: number) => add(g, new THREE.IcosahedronGeometry(r, 1), c, x, y, z);

function extrude(g: THREE.Object3D, c: number, pts: [number, number][], depth = 0.3) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  return add(g, geo, c);
}

const BUILD: Record<ItemKind, (g: THREE.Group) => void> = {
  coin(g) {
    cyl(g, 0xf5b301, 0, 0, 0, 0.9, 0.22, 0.9, 24).rotation.x = Math.PI / 2;
    cyl(g, 0xffd95a, 0, 0, 0, 0.66, 0.28, 0.66, 24).rotation.x = Math.PI / 2;
    // знак рубля с обеих сторон
    for (const z of [0.18, -0.18]) {
      box(g, 0x8a5a00, -0.15, 0, z, 0.14, 0.95, 0.04);
      box(g, 0x8a5a00, 0.08, 0.4, z, 0.45, 0.13, 0.04);
      box(g, 0x8a5a00, 0.08, 0.02, z, 0.45, 0.13, 0.04);
      box(g, 0x8a5a00, 0.28, 0.21, z, 0.13, 0.4, 0.04);
      box(g, 0x8a5a00, -0.1, -0.2, z, 0.55, 0.11, 0.04);
    }
  },
  flag(g) {
    cyl(g, 0xcbd5e1, -0.7, 0, 0, 0.08, 2.2);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) box(g, (i + j) % 2 ? 0x111111 : 0xffffff, -0.5 + i * 0.32, 0.9 - j * 0.32, Math.sin(i * 1.3) * 0.12, 0.32, 0.32, 0.08);
  },
  parcel(g) {
    box(g, 0xc58b4e, 0, 0, 0, 1.4, 1.1, 1.2);
    box(g, 0xe11d48, 0, 0, 0, 0.22, 1.14, 1.24);
    box(g, 0xe11d48, 0, 0, 0, 1.44, 1.14, 0.22);
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.22, 0.08, 6, 12), 0xe11d48, s * 0.2, 0.72, 0).rotation.z = s * 0.7;
  },
  trap(g) {
    box(g, 0x334155, 0, 0, 0, 1.5, 0.7, 0.9);
    for (let i = -2; i <= 2; i++) box(g, i % 2 ? 0x111827 : 0xfacc15, i * 0.28, 0.38, 0, 0.26, 0.08, 0.92);
    box(g, 0x4dffa0, 0, 0.5, 0, 0.9, 0.12, 0.4);
    cyl(g, 0x94a3b8, 0.95, 0, 0, 0.14, 0.5).rotation.z = Math.PI / 2;
    for (const x of [-0.6, 0.6]) cyl(g, 0x111827, x, -0.45, 0.4, 0.18, 0.14).rotation.x = Math.PI / 2;
  },
  probe(g) {
    cyl(g, 0xc7d2fe, 0, 0, 0, 0.45, 0.9, 0.3);
    for (const s of [-1, 1]) {
      box(g, 0x1e3a8a, s * 1.05, 0, 0, 1, 0.65, 0.07);
      box(g, 0x93c5fd, s * 1.05, 0, 0.05, 0.06, 0.65, 0.02);
    }
    add(g, new THREE.SphereGeometry(0.42, 12, 6, 0, 6.28, 0, 1.1), 0xf8fafc, 0, 0.9, 0).rotation.x = Math.PI;
    ball(g, 0xc084fc, 0, -0.6, 0, 0.2);
  },
  bone(g) {
    const b = new THREE.Group();
    cyl(b, 0xf5ead0, 0, 0, 0, 0.2, 1.4);
    for (const y of [-0.75, 0.75]) for (const x of [-0.22, 0.22]) ball(b, 0xf5ead0, x, y, 0, 0.3);
    b.rotation.z = 0.9;
    g.add(b);
  },
  extinguisher(g) {
    cyl(g, 0xdc2626, 0, 0, 0, 0.45, 1.4);
    ball(g, 0xdc2626, 0, 0.7, 0, 0.45);
    cyl(g, 0x1f2937, 0, 1.2, 0, 0.14, 0.3);
    box(g, 0x1f2937, 0.25, 1.35, 0, 0.6, 0.1, 0.16);
    add(g, new THREE.TorusGeometry(0.45, 0.06, 6, 14, Math.PI), 0x111827, 0.2, 0.85, 0).rotation.z = -1.3;
    box(g, 0xfef3c7, 0, 0.05, 0.45, 0.45, 0.5, 0.05);
  },
  pizza(g) {
    extrude(g, 0xfbbf24, [[0, -1], [0.85, 0.8], [-0.85, 0.8]], 0.2);
    box(g, 0xb45309, 0, 0.9, 0, 1.85, 0.3, 0.34);
    for (const [x, y] of [[0, 0.3], [-0.3, 0.5], [0.25, -0.25]]) for (const z of [0.16, -0.16]) cyl(g, 0xdc2626, x, y, z, 0.2, 0.06).rotation.x = Math.PI / 2;
  },
  cartridge(g) {
    for (const x of [-0.45, 0, 0.45]) {
      cyl(g, 0xdbeafe, x, 0, 0, 0.18, 1.1);
      cyl(g, 0x2563eb, x, 0.66, 0, 0.2, 0.22);
      cyl(g, 0x2563eb, x, -0.66, 0, 0.2, 0.22);
    }
    box(g, 0xdc2626, 0, 0, 0, 1.3, 0.28, 0.42);
  },
  batarang(g) {
    extrude(g, 0x475569, [[0, 0.35], [0.2, 0.6], [0.3, 0.3], [1.4, 0.55], [1, -0.1], [0.6, 0], [0.4, -0.35], [0, -0.1], [-0.4, -0.35], [-0.6, 0], [-1, -0.1], [-1.4, 0.55], [-0.3, 0.3], [-0.2, 0.6]], 0.14);
  },
  plate(g) {
    box(g, 0x8a97a8, 0, 0, 0, 1.4, 1.4, 0.22);
    for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) ball(g, 0x334155, x, y, 0.13, 0.11);
    extrude(g, 0xfacc15, [[0, 0.4], [0.4, -0.3], [-0.4, -0.3]], 0.28);
  },
  jar(g) {
    cyl(g, 0x4ade80, 0, -0.1, 0, 0.6, 1);
    cyl(g, 0xbbf7d0, 0, 0.55, 0, 0.45, 0.25);
    cyl(g, 0x7c2d12, 0, 0.78, 0, 0.52, 0.22);
    for (const [x, y] of [[-0.2, 0], [0.25, -0.25], [0.05, 0.25]]) ball(g, 0x166534, x, y, 0.55, 0.11);
  },
  book(g) {
    box(g, 0x7f1d1d, 0, 0, -0.18, 1.3, 1.6, 0.12);
    box(g, 0x7f1d1d, 0, 0, 0.18, 1.3, 1.6, 0.12);
    box(g, 0xfef9e7, 0.05, 0, 0, 1.18, 1.48, 0.26);
    box(g, 0x7f1d1d, -0.66, 0, 0, 0.12, 1.6, 0.46);
    box(g, 0xfacc15, 0, 0.3, 0.26, 0.75, 0.25, 0.03);
  },
  receipt(g) {
    box(g, 0xfffbeb, 0, 0, 0, 0.95, 1.7, 0.06);
    for (let i = 0; i < 6; i++) box(g, 0x475569, i % 2 ? -0.1 : 0.02, 0.6 - i * 0.22, 0.05, i % 2 ? 0.55 : 0.75, 0.07, 0.02);
    for (let i = -3; i <= 3; i++) box(g, 0x111827, i * 0.11, -0.66, 0.05, i % 2 ? 0.03 : 0.06, 0.22, 0.02);
  },
  paw(g) {
    ball(g, 0xfb923c, 0, -0.25, 0, 0.6).scale.z = 0.5;
    for (const [x, y] of [[-0.65, 0.3], [-0.24, 0.7], [0.24, 0.7], [0.65, 0.3]]) ball(g, 0xfb923c, x, y, 0, 0.25).scale.z = 0.6;
  },
  bulb(g) {
    ball(g, 0xfef08a, 0, 0.25, 0, 0.62);
    cyl(g, 0xfef08a, 0, -0.3, 0, 0.3, 0.3, 0.45);
    for (let i = 0; i < 3; i++) cyl(g, 0x94a3b8, 0, -0.55 - i * 0.17, 0, 0.3, 0.13);
  },
  battery(g) {
    cyl(g, 0x16a34a, 0, 0, 0, 0.55, 1.4);
    cyl(g, 0x111827, 0, 0.45, 0, 0.57, 0.45);
    cyl(g, 0xcbd5e1, 0, 0.86, 0, 0.2, 0.3);
    extrude(g, 0xfde047, [[0.12, 0.35], [-0.25, -0.05], [0, -0.05], [-0.12, -0.45], [0.25, 0.02], [0, 0.02]], 0.1).position.set(0, -0.1, 0.58);
  },
  hourglass(g) {
    cyl(g, 0xfde68a, 0, -0.4, 0, 0.55, 0.75, 0.08);
    cyl(g, 0x93c5fd, 0, 0.4, 0, 0.08, 0.75, 0.55);
    for (const y of [-0.86, 0.86]) cyl(g, 0x92400e, 0, y, 0, 0.7, 0.18);
    for (const a of [0, 2.1, 4.2]) cyl(g, 0x92400e, Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6, 0.06, 1.6);
  },
  star(g) {
    const pts: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? 0.48 : 1.05;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    extrude(g, 0xffc933, pts, 0.32);
    for (const x of [-0.18, 0.18]) for (const z of [0.23, -0.23]) box(g, 0x4a3000, x, 0.08, z, 0.09, 0.22, 0.03);
  },
  duck(g) {
    ball(g, 0xfacc15, 0, -0.2, 0, 0.75).scale.set(1.2, 0.85, 1);
    ball(g, 0xfacc15, 0.55, 0.55, 0, 0.45);
    cyl(g, 0xf97316, 1.05, 0.48, 0, 0.18, 0.4, 0.05).rotation.z = -Math.PI / 2;
    for (const z of [-0.3, 0.3]) ball(g, 0x111827, 0.82, 0.68, z, 0.08);
    cyl(g, 0xfacc15, -0.85, 0.05, 0, 0.25, 0.5, 0).rotation.z = 0.9;
  },
  balloon(g) {
    ball(g, 0xf43f5e, 0, 0.45, 0, 0.75).scale.y = 1.2;
    cyl(g, 0xf43f5e, 0, -0.48, 0, 0.16, 0.18, 0.02);
    for (let i = 0; i < 4; i++) box(g, 0xe2e8f0, Math.sin(i * 2) * 0.08, -0.7 - i * 0.22, 0, 0.04, 0.24, 0.04);
  },
  gift(g) {
    box(g, 0x7c3aed, 0, -0.1, 0, 1.2, 1, 1.2);
    box(g, 0x8b5cf6, 0, 0.48, 0, 1.34, 0.24, 1.34);
    box(g, 0xf8fafc, 0, 0.02, 0, 0.2, 1.26, 1.36);
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.24, 0.09, 6, 12), 0xf8fafc, s * 0.22, 0.75, 0).rotation.z = s * 0.6;
  },
  flower(g) {
    cyl(g, 0x15803d, 0, -0.45, 0, 0.08, 1.2);
    for (let i = 0; i < 6; i++) ball(g, 0xf472b6, Math.cos(i * 1.047) * 0.45, 0.45 + Math.sin(i * 1.047) * 0.45, 0, 0.28).scale.z = 0.45;
    ball(g, 0xfacc15, 0, 0.45, 0.06, 0.27);
    box(g, 0x22c55e, 0.3, -0.4, 0, 0.55, 0.18, 0.12).rotation.z = 0.6;
  },
  cake(g) {
    cyl(g, 0xfbcfe8, 0, -0.45, 0, 0.9, 0.55);
    cyl(g, 0xfff1f2, 0, 0.05, 0, 0.65, 0.45);
    cyl(g, 0xfbcfe8, 0, 0.47, 0, 0.4, 0.4);
    for (const x of [-0.14, 0.14]) {
      cyl(g, 0x38bdf8, x, 0.85, 0, 0.05, 0.35);
      ball(g, 0xfb923c, x, 1.1, 0, 0.09);
    }
    for (let i = 0; i < 8; i++) ball(g, 0xdc2626, Math.cos(i * 0.785) * 0.72, -0.14, Math.sin(i * 0.785) * 0.72, 0.11);
  },
  trophy(g) {
    cyl(g, 0xfbbf24, 0, 0.45, 0, 0.3, 0.9, 0.75);
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.33, 0.09, 6, 14), 0xfbbf24, s * 0.68, 0.55, 0);
    cyl(g, 0xfbbf24, 0, -0.2, 0, 0.14, 0.45);
    box(g, 0x7c2d12, 0, -0.62, 0, 0.95, 0.4, 0.95);
  },
  rocket(g) {
    cyl(g, 0xf8fafc, 0, 0, 0, 0.45, 1.3);
    cyl(g, 0xe11d48, 0, 1, 0, 0.45, 0.7, 0);
    for (let i = 0; i < 3; i++) {
      const f = box(g, 0xe11d48, Math.cos(i * 2.1) * 0.55, -0.55, Math.sin(i * 2.1) * 0.55, 0.45, 0.6, 0.1);
      f.rotation.y = -i * 2.1;
    }
    ball(g, 0x38bdf8, 0, 0.25, 0.42, 0.18);
    cyl(g, 0xfb923c, 0, -0.95, 0, 0.02, 0.6, 0.3);
  },
  milk(g) {
    box(g, 0xf8fafc, 0, -0.2, 0, 0.9, 1.3, 0.9);
    cyl(g, 0xf8fafc, 0, 0.66, 0, 0.64, 0.42, 0, 4).rotation.y = Math.PI / 4;
    box(g, 0x2563eb, 0, -0.2, 0, 0.93, 0.55, 0.93);
    box(g, 0x2563eb, 0, 0.9, 0, 0.6, 0.18, 0.08);
  },
  tire(g) {
    add(g, new THREE.TorusGeometry(0.75, 0.34, 10, 22), 0x262b36);
    cyl(g, 0xcbd5e1, 0, 0, 0, 0.42, 0.34).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) box(g, 0x475569, 0, 0, 0.19, 0.1, 0.8, 0.04).rotation.z = (i * Math.PI) / 3;
  },
  radar(g) {
    box(g, 0x1f2937, 0, 0.15, 0, 1.3, 0.8, 0.9);
    cyl(g, 0x38bdf8, 0, 0.15, 0.55, 0.3, 0.25).rotation.x = Math.PI / 2;
    box(g, 0xe11d48, 0, 0.68, 0, 0.5, 0.22, 0.3);
    box(g, 0x475569, 0, -0.55, 0, 0.3, 0.8, 0.3);
  },
  fire(g) {
    extrude(g, 0xf97316, [[0, 1.1], [0.35, 0.4], [0.7, 0.55], [0.75, -0.3], [0.35, -0.85], [-0.35, -0.85], [-0.75, -0.3], [-0.55, 0.45], [-0.25, 0.2]], 0.32);
    extrude(g, 0xfde047, [[0, 0.4], [0.35, -0.25], [0.15, -0.65], [-0.15, -0.65], [-0.35, -0.25]], 0.46);
  },
  lotus(g) {
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.42;
      const p = ball(g, i % 2 ? 0x34d399 : 0xa7f3d0, Math.sin(a) * 0.7, Math.cos(a) * 0.45 - 0.2, 0, 0.3);
      p.scale.set(0.6, 1.7, 0.4);
      p.rotation.z = -a;
    }
    box(g, 0x065f46, 0, -0.55, 0, 1.6, 0.18, 0.7);
  },
  cone(g) {
    cyl(g, 0xf97316, 0, 0.1, 0, 0.55, 1.5, 0.08);
    cyl(g, 0xffffff, 0, 0.15, 0, 0.36, 0.28, 0.29);
    box(g, 0x1f2937, 0, -0.72, 0, 1.25, 0.18, 1.25);
  },
  map(g) {
    for (let i = -1; i <= 1; i++) box(g, i ? 0xfef3c7 : 0xfde68a, i * 0.6, 0, i ? 0.1 : -0.08, 0.62, 1.4, 0.07).rotation.y = i * 0.35;
    for (let i = 0; i < 6; i++) box(g, 0xdc2626, -0.65 + i * 0.26, Math.sin(i * 1.7) * 0.35, 0.18, 0.15, 0.08, 0.03);
  },
  suitcase(g) {
    box(g, 0x92400e, 0, -0.1, 0, 1.6, 1.15, 0.55);
    add(g, new THREE.TorusGeometry(0.3, 0.08, 6, 14, Math.PI), 0x451a03, 0, 0.48, 0);
    for (const x of [-0.45, 0.45]) box(g, 0xfbbf24, x, -0.1, 0, 0.12, 1.19, 0.59);
  },
  parking(g) {
    box(g, 0x2563eb, 0, 0, 0, 1.5, 1.5, 0.22);
    for (const z of [0.13, -0.13]) {
      box(g, 0xffffff, -0.28, 0, z, 0.2, 1.05, 0.05);
      box(g, 0xffffff, 0.02, 0.42, z, 0.55, 0.2, 0.05);
      box(g, 0xffffff, 0.02, 0, z, 0.55, 0.2, 0.05);
      box(g, 0xffffff, 0.32, 0.21, z, 0.2, 0.45, 0.05);
    }
  },
  leaf(g) {
    extrude(g, 0x22c55e, [[0, 1.05], [0.65, 0.45], [0.7, -0.2], [0.25, -0.7], [0, -0.75], [-0.25, -0.7], [-0.7, -0.2], [-0.65, 0.45]], 0.16);
    box(g, 0x14532d, 0, -0.2, 0, 0.09, 1.6, 0.26);
  },
  bridge(g) {
    for (let i = -3; i <= 3; i++) box(g, 0xa16207, i * 0.33, -Math.abs(i) * 0.04, 0, 0.28, 0.16, 1.1);
    for (const x of [-1.1, 1.1]) for (const z of [-0.55, 0.55]) box(g, 0x78350f, x, 0.3, z, 0.14, 1, 0.14);
    for (const z of [-0.55, 0.55]) box(g, 0x78350f, 0, 0.7, z, 2.2, 0.08, 0.08);
  },
  pumpkin(g) {
    for (let i = 0; i < 4; i++) ball(g, i % 2 ? 0xf97316 : 0xea580c, 0, 0, 0, 0.8).scale.set(Math.abs(Math.cos(i * 0.785)) * 0.6 + 0.5, 0.85, Math.abs(Math.sin(i * 0.785)) * 0.6 + 0.5);
    cyl(g, 0x3f6212, 0, 0.8, 0, 0.14, 0.4);
  },
};

export function makeItem(kind: ItemKind, scale = 1.15) {
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  BUILD[kind](inner);
  inner.scale.setScalar(scale);
  inner.name = "item";
  outer.add(inner);
  return outer;
}

/** волна: предмет плывёт вверх-вниз, вращается и чуть покачивается */
export function waveItem(g: THREE.Object3D, t: number, phase = 0, base = 2) {
  const o = g.getObjectByName("item") ?? g;
  o.position.y = base + Math.sin(t * 2.6 + phase) * 0.45;
  o.rotation.y = t * 1.8 + phase + Math.sin(t * 2.6 + phase) * 0.5;
  o.rotation.z = Math.sin(t * 1.9 + phase) * 0.22;
}

/** предмет по названию из сюжета задания */
const BY_NAME: [RegExp, ItemKind][] = [
  [/Ловуш/, "trap"], [/зонд/i, "probe"], [/Окамен/, "bone"], [/Огнетуш/, "extinguisher"], [/пицц/i, "pizza"], [/паутин/i, "cartridge"],
  [/Бэтаранг/, "batarang"], [/пластин/i, "plate"], [/слизи/, "jar"], [/гроссбух/, "book"], [/квитанц/i, "receipt"], [/След/, "paw"], [/Лампоч/, "bulb"],
];
export const itemByName = (name: string): ItemKind => BY_NAME.find(([r]) => r.test(name))?.[1] ?? "gift";
