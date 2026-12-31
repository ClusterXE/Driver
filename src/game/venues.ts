// Здания, в которые можно въехать: гараж и локации спецзаданий с интерьерами и сценами.
// Крыша и ближние к камере стены тают, когда машина внутри.
import * as THREE from "three";
import { buildCar, cityMaterial } from "./assets";
import { signBoard } from "./decor";
import { makeItem, waveItem, type ItemKind } from "./items";
import { X, Z, hasH, zoneOf } from "./map";

export type VenueId = "garage" | "mansion" | "hangar" | "lab" | "studio" | "pizzeria" | "editorial" | "police";
export type Line = [string, string];

interface Def {
  name: string;
  sign: string;
  wall: number;
  trim: number;
  floor: number;
  /** где хотелось бы поставить здание */
  near: [number, number];
}
export const VENUES: Record<VenueId, Def> = {
  garage: { name: "Гараж «Driver»", sign: "DRIVER GARAGE", wall: 0x2b3445, trim: 0xe11d48, floor: 0x565f6e, near: [-47, 40] },
  mansion: { name: "Особняк ловцов", sign: "ОСОБНЯК", wall: 0x4a3b5c, trim: 0x8a6d4b, floor: 0x5b3a29, near: [-150, 20] },
  hangar: { name: "Бункер агентства", sign: "АГЕНТСТВО 0", wall: 0x56636f, trim: 0x2dd4bf, floor: 0x3a424d, near: [-120, 80] },
  lab: { name: "Институт времени", sign: "ИНСТИТУТ ВРЕМЕНИ", wall: 0xb9b2a0, trim: 0x2563eb, floor: 0x9ca3af, near: [80, -100] },
  studio: { name: "Телестудия «Канал 5»", sign: "КАНАЛ 5", wall: 0x1e293b, trim: 0x38bdf8, floor: 0x312e81, near: [150, 40] },
  pizzeria: { name: "Пиццерия «У Сенсея»", sign: "У СЕНСЕЯ", wall: 0x9c4a35, trim: 0x15803d, floor: 0xd9b38c, near: [-40, -110] },
  editorial: { name: "Редакция «Вечерний гудок»", sign: "РЕДАКЦИЯ", wall: 0xc2a477, trim: 0x1f2937, floor: 0x78716c, near: [90, 90] },
  police: { name: "Центральный участок", sign: "ПОЛИЦИЯ", wall: 0x33507a, trim: 0xf8fafc, floor: 0x94a3b8, near: [-100, -150] },
};

export interface Lot {
  id: VenueId;
  /** центр здания */
  x: number;
  z: number;
  /** ось улицы, на которую выходят ворота */
  street: number;
}
export const LOT_W = 18;
export const LOT_D = 15;
export const lotRect = (l: Lot) => ({ x0: l.x - LOT_W / 2, x1: l.x + LOT_W / 2, z0: l.z - LOT_D / 2, z1: l.z + LOT_D / 2 });

type Rect = { x0: number; x1: number; z0: number; z1: number };

/** подбор участков: свободное место вдоль улицы, воротами к камере */
export function planVenues(free: (r: Rect, pad?: number) => boolean, ground: (x: number, z: number) => number, reserve: (r: Rect) => void): Lot[] {
  const lots: Lot[] = [{ id: "garage", x: -47, z: 40.6, street: Z[4] }];
  reserve(lotRect(lots[0]));
  const spots: Lot[] = [];
  for (let j = 1; j < Z.length; j++)
    for (let i = 0; i < X.length - 1; i++) {
      const zone = zoneOf(i, j - 1);
      if (!hasH(i, j) || zone === "park" || zone === "river" || zone === "plaza" || zone === "gas") continue;
      for (let x = X[i] + 8.6 + LOT_W / 2; x <= X[i + 1] - 8.6 - LOT_W / 2; x += 2)
        spots.push({ id: "garage", x, z: Z[j] - 8.35 - LOT_D / 2, street: Z[j] });
    }
  for (const id of Object.keys(VENUES) as VenueId[]) {
    if (id === "garage") continue;
    const [nx, nz] = VENUES[id].near;
    const sorted = spots.slice().sort((a, b) => Math.hypot(a.x - nx, a.z - nz) - Math.hypot(b.x - nx, b.z - nz));
    for (const s of sorted) {
      const r = lotRect(s);
      if (lots.some((l) => Math.hypot(l.x - s.x, l.z - s.z) < 48) || Math.abs(s.x + 92) < LOT_W / 2 + 7 || (s.x > -62 && s.x < 52 && s.z > 24 && s.z < 66)) continue;
      const h = [ground(r.x0, r.z0), ground(r.x1, r.z0), ground(r.x0, r.z1), ground(r.x1, r.z1)];
      if (Math.max(...h) - Math.min(...h) > 0.35 || !free(r, 0.2)) continue;
      lots.push({ ...s, id });
      reserve(r);
      break;
    }
  }
  return lots;
}

const mats = new Map<string, THREE.Material>();
const lam = (c: number) => (mats.get("l" + c) ?? mats.set("l" + c, new THREE.MeshLambertMaterial({ color: c })).get("l" + c)!) as THREE.MeshLambertMaterial;
const glow = (c: number) => (mats.get("g" + c) ?? mats.set("g" + c, new THREE.MeshBasicMaterial({ color: c })).get("g" + c)!) as THREE.MeshBasicMaterial;
const unit = new THREE.BoxGeometry(1, 1, 1);

function box(g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const q = new THREE.Mesh(unit, m);
  q.position.set(x, y + sy / 2, z);
  q.scale.set(sx, sy, sz);
  q.receiveShadow = true;
  g.add(q);
  return q;
}
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
  const q = new THREE.Mesh(geo, m);
  q.position.set(x, y, z);
  g.add(q);
  return q;
}

type Anim = (t: number) => void;

/** человечек интерьера */
function fig(g: THREE.Object3D, anim: Anim[], x: number, z: number, body: number, o: { skin?: number; hat?: number; ry?: number; s?: number; wave?: boolean } = {}) {
  const f = new THREE.Group();
  const skin = lam(o.skin ?? 0xe8b48c);
  for (const s of [-0.22, 0.22]) box(f, lam(0x1f2937), s, 0, 0, 0.3, 0.8, 0.34);
  box(f, lam(body), 0, 0.8, 0, 0.9, 1, 0.55);
  box(f, skin, 0, 1.85, 0, 0.62, 0.6, 0.6);
  for (const s of [-0.15, 0.15]) box(f, glow(0x111111), s, 2.18, 0.31, 0.09, 0.11, 0.02);
  if (o.hat !== undefined) box(f, lam(o.hat), 0, 2.4, 0, 0.7, 0.22, 0.7);
  const arms = [-0.6, 0.6].map((s) => {
    const a = new THREE.Group();
    a.position.set(s, 1.7, 0);
    box(a, lam(body), 0, -0.75, 0, 0.26, 0.8, 0.3);
    box(a, skin, 0, -0.95, 0, 0.22, 0.2, 0.22);
    f.add(a);
    return a;
  });
  f.position.set(x, 0, z);
  f.rotation.y = o.ry ?? 0;
  f.scale.setScalar(o.s ?? 1);
  g.add(f);
  const p = x * 3 + z;
  anim.push((t) => {
    f.position.y = Math.abs(Math.sin(t * 2.2 + p)) * 0.07;
    arms[0].rotation.x = Math.sin(t * 2 + p) * 0.35;
    arms[1].rotation.x = o.wave ? -2.4 + Math.sin(t * 7 + p) * 0.4 : -Math.sin(t * 1.7 + p) * 0.35;
  });
  return f;
}

function item(g: THREE.Object3D, anim: Anim[], kind: ItemKind, x: number, z: number, y = 2.4, s = 0.8) {
  const it = makeItem(kind, s);
  it.position.set(x, 0, z);
  g.add(it);
  anim.push((t) => waveItem(it, t, x, y));
}

/** внутренности: координаты от центра здания, ворота смотрят в +z */
const INTERIOR: Record<VenueId, (g: THREE.Group, a: Anim[]) => void> = {
  garage(g, a) {
    const carMat = cityMaterial();
    for (const [s, model, c] of [[-1, "x_sport", 0x94a3b8], [1, "car_sedan", 0x475569]] as const) {
      box(g, lam(0xf59e0b), s * 6.2, 0, -5.2, 0.3, 2.2, 0.3);
      box(g, lam(0xf59e0b), s * 6.2, 0, -0.4, 0.3, 2.2, 0.3);
      const deck = box(g, lam(c), s * 6.2, 1.2, -2.8, 3, 0.2, 5);
      const car = buildCar(model, carMat).group;
      car.position.set(s * 6.2, 1.4, -2.8);
      g.add(car);
      if (s > 0) a.push((t) => {
        car.position.y = 1.4 + Math.sin(t * 0.8) * 0.45;
        deck.position.y = car.position.y - 0.1;
      });
    }
    box(g, lam(0xb91c1c), -1.5, 0, -6.7, 3.4, 1.3, 0.8);
    box(g, lam(0x64748b), -1.5, 2, -7.2, 4.4, 2, 0.1);
    for (let i = 0; i < 9; i++) box(g, lam(0xf8fafc), -3.4 + i * 0.48, 2.4 + (i % 3) * 0.3, -7.1, 0.14, 0.9, 0.08);
    for (let k = 0; k < 4; k++) mesh(g, new THREE.TorusGeometry(0.62, 0.28, 8, 18).rotateX(Math.PI / 2), lam(0x15181f), 3, 0.3 + k * 0.55, -6.3);
    box(g, glow(0xe11d48), 0, 4.6, -7.3, 10, 0.16, 0.1);
    for (const x of [-4.5, 0, 4.5]) box(g, glow(0xe0f2fe), x, 5.6, -3, 0.25, 0.1, 6);
    fig(g, a, -3.2, -4.6, 0x2563eb, { hat: 0x1e3a8a, ry: 2.6 });
    fig(g, a, 3.4, 0.6, 0x2563eb, { hat: 0xf59e0b, ry: -0.8, wave: true });
    const sparks = Array.from({ length: 14 }, () => box(g, glow(0xfde047), 0, 0, 0, 0.09, 0.09, 0.09));
    a.push((t) => sparks.forEach((m, i) => {
      const u = (t * 2 + i / 14) % 1;
      m.position.set(-4.6 + Math.cos(i) * u * 2, 1.4 + Math.sin(u * 3.14) - u, -2 + Math.sin(i * 2) * u * 2);
      m.visible = Math.sin(t * 1.3) > -0.2;
    }));
  },
  mansion(g, a) {
    box(g, lam(0x7f1d1d), 0, 0.02, 0, 6, 0.04, 11);
    for (const x of [-7, -4]) for (let k = 0; k < 4; k++) {
      box(g, lam(0x4a2c1a), x, k * 1.1, -6.9, 2.7, 0.18, 0.8);
      for (let i = 0; i < 9; i++) box(g, lam([0x991b1b, 0x166534, 0x1e40af, 0xa16207][(i + k) % 4]), x - 1.1 + i * 0.27, k * 1.1 + 0.18, -6.9, 0.2, 0.7 + (i % 3) * 0.08, 0.5);
    }
    box(g, lam(0x57534e), 3.5, 0, -6.9, 4, 3, 0.8);
    box(g, glow(0x0c0a09), 3.5, 0.3, -6.45, 2.4, 1.8, 0.1);
    const fire = [0, 1, 2, 3, 4].map((i) => box(g, glow(i % 2 ? 0xf97316 : 0xfacc15), 2.7 + i * 0.4, 0.35, -6.35, 0.35, 1, 0.1));
    a.push((t) => fire.forEach((f, i) => {
      f.scale.y = 0.6 + Math.abs(Math.sin(t * 9 + i * 1.9)) * 0.8;
      f.position.y = 0.35 + f.scale.y / 2;
    }));
    box(g, lam(0x111827), -6.5, 0.9, 0, 2.2, 1, 3.2);
    box(g, lam(0xf8fafc), -5.2, 1.6, 0, 0.4, 0.14, 2.8);
    for (const [x, z] of [[-3.6, -5], [6.8, -5], [6.8, 2], [-7.5, 3.4]]) {
      box(g, lam(0x8a6d4b), x, 0, z, 0.2, 2, 0.2);
      const f = box(g, glow(0xffd36b), x, 2, z, 0.26, 0.45, 0.26);
      a.push((t) => (f.scale.y = 0.35 + Math.abs(Math.sin(t * 11 + x)) * 0.25));
    }
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.55, depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const gh = new THREE.Group();
      mesh(gh, new THREE.IcosahedronGeometry(0.7, 2), ghostMat, 0, 0, 0);
      mesh(gh, new THREE.ConeGeometry(0.66, 1.5, 10), ghostMat, 0, -0.8, 0).rotation.x = Math.PI;
      for (const s of [-0.22, 0.22]) box(gh, glow(0x0b0d12), s, 0, 0.66, 0.16, 0.24, 0.06);
      g.add(gh);
      a.push((t) => gh.position.set(Math.cos(t * 0.8 + i * 2.1) * 5, 3.6 + Math.sin(t * 2 + i) * 0.6, -2 + Math.sin(t * 0.8 + i * 2.1) * 3));
    }
    fig(g, a, 4.6, -1, 0xc8a26a, { hat: 0x57534e, ry: -1.2, wave: true });
    item(g, a, "trap", 5.6, 3);
  },
  hangar(g, a) {
    for (let i = -8; i <= 8; i += 2) box(g, glow(i % 4 ? 0x134e4a : 0x2dd4bf), i, 0.02, -1, 0.12, 0.03, 11);
    const ufo = new THREE.Group();
    mesh(ufo, new THREE.SphereGeometry(3, 24, 10), lam(0x9ca3af), 0, 0, 0).scale.y = 0.28;
    mesh(ufo, new THREE.SphereGeometry(1.2, 18, 10), glow(0x67e8f9), 0, 0.6, 0);
    for (let k = 0; k < 10; k++) box(ufo, glow(k % 2 ? 0x4ade80 : 0xf472b6), Math.cos(k * 0.628) * 2.7, -0.15, Math.sin(k * 0.628) * 2.7, 0.25, 0.25, 0.25);
    ufo.position.set(-4.6, 2.6, -3.4);
    g.add(ufo);
    a.push((t) => {
      ufo.rotation.y = t * 0.6;
      ufo.position.y = 2.6 + Math.sin(t * 1.6) * 0.3;
    });
    for (const x of [2.5, 4.8, 7.1]) {
      mesh(g, new THREE.CylinderGeometry(0.8, 0.8, 3.6, 14), new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.3, depthWrite: false }), x, 2.1, -6);
      box(g, lam(0x1f2937), x, 0, -6, 1.9, 0.3, 1.9);
      const alien = box(g, lam(0x84cc16), x, 1.2, -6, 0.6, 1.3, 0.4);
      a.push((t) => (alien.position.y = 1.9 + Math.sin(t * 1.4 + x) * 0.35));
    }
    for (let i = 0; i < 4; i++) {
      box(g, lam(0x1f2937), 6.8, 0, -2.4 + i * 1.7, 1, 1.1, 1.4);
      const scr = box(g, glow(0x22d3ee), 6.8, 1.15, -2.4 + i * 1.7, 0.12, 0.9, 1.2);
      a.push((t) => (scr.material = glow([0x22d3ee, 0x4ade80, 0x0ea5e9][Math.floor(t * 3 + i) % 3])));
    }
    fig(g, a, 4.6, 0, 0x111827, { hat: 0x111827, ry: -1.4 });
    fig(g, a, -5.4, 2.4, 0x111827, { ry: 2.4 });
    item(g, a, "battery", 3.6, 2.8);
  },
  lab(g, a) {
    const ring = new THREE.Group();
    mesh(ring, new THREE.TorusGeometry(3, 0.45, 12, 40), lam(0x94a3b8), 0, 0, 0);
    const swirl = mesh(ring, new THREE.CircleGeometry(2.6, 30), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide }), 0, 0, 0);
    for (let k = 0; k < 8; k++) box(ring, glow(0xfacc15), Math.cos(k * 0.785) * 3, Math.sin(k * 0.785) * 3 - 0.2, 0.4, 0.35, 0.35, 0.2);
    ring.position.set(-4, 3.4, -6);
    g.add(ring);
    a.push((t) => {
      swirl.rotation.z = t * 4;
      swirl.scale.setScalar(0.85 + Math.sin(t * 6) * 0.12);
    });
    // скелет ящера
    for (let i = 0; i < 9; i++) box(g, lam(0xf5ead0), 1.6 + i * 0.6, 2.2 + Math.sin(i * 0.45) * 0.9, -5.8, 0.45, 0.35, 0.45);
    box(g, lam(0xf5ead0), 7, 3, -5.8, 1.5, 0.9, 0.9);
    for (const x of [2.6, 4.6]) box(g, lam(0xf5ead0), x, 0, -5.8, 0.28, 2.6, 0.28);
    for (const x of [-7.6, 7.6]) {
      box(g, lam(0x475569), x, 0, -0.5, 0.9, 2.6, 0.9);
      mesh(g, new THREE.SphereGeometry(0.6, 12, 8), lam(0xcbd5e1), x, 3, -0.5);
    }
    const bolts = Array.from({ length: 10 }, () => box(g, glow(0xbfdbfe), 0, 0, 0, 0.6, 0.08, 0.08));
    a.push((t) => bolts.forEach((b, i) => {
      b.visible = Math.sin(t * 7) > 0.2;
      b.position.set(-7 + i * 1.55 + Math.sin(t * 40 + i) * 0.3, 3 + Math.sin(t * 33 + i * 2) * 0.5, -0.5);
    }));
    box(g, lam(0x14532d), -7, 1.6, 2.6, 0.15, 2.4, 3.2);
    for (let i = 0; i < 6; i++) box(g, lam(0xf8fafc), -6.9, 2 + (i % 3) * 0.6, 1.6 + (i % 2) * 1.4, 0.04, 0.09, 1);
    fig(g, a, 4.4, 0.5, 0xf8fafc, { hat: 0xe2e8f0, ry: -1.3, wave: true });
    item(g, a, "hourglass", -5.2, 1.8);
    item(g, a, "bone", 5.6, -2.4);
  },
  studio(g, a) {
    box(g, lam(0x4c1d95), 0, 0.02, -4.4, 12, 0.35, 4.6);
    box(g, lam(0xf8fafc), -1, 0.35, -3.6, 6, 1.2, 1.2);
    box(g, glow(0x38bdf8), -1, 0.9, -2.97, 5.6, 0.25, 0.06);
    fig(g, a, -2.4, -4.8, 0x7c3aed, { hat: 0x3f2a1d });
    fig(g, a, 0.6, -4.8, 0xbe123c, { hat: 0xf59e0b, wave: true });
    box(g, lam(0x0f172a), 0, 1.8, -7.2, 13, 4.4, 0.2);
    const bars = Array.from({ length: 14 }, (_, i) => box(g, glow(i % 3 ? 0x0ea5e9 : 0xf43f5e), -5.9 + i * 0.9, 2.2, -7.05, 0.6, 1, 0.05));
    a.push((t) => bars.forEach((b, i) => {
      b.scale.y = 0.5 + Math.abs(Math.sin(t * 2 + i * 0.6)) * 2.8;
      b.position.y = 2.2 + b.scale.y / 2;
    }));
    for (const x of [-6.4, 6.2]) {
      box(g, lam(0x111827), x, 0, 0, 0.18, 1.7, 0.18);
      box(g, lam(0x1f2937), x, 1.7, 0, 0.9, 0.8, 1.3);
      mesh(g, new THREE.CylinderGeometry(0.3, 0.3, 0.5, 14).rotateX(Math.PI / 2), lam(0x475569), x, 2.1, -0.85);
      const rec = box(g, glow(0xff2d2d), x, 2.55, 0.4, 0.18, 0.18, 0.18);
      a.push((t) => (rec.visible = Math.sin(t * 5) > 0));
      fig(g, a, x + (x < 0 ? 1 : -1), 1.2, 0x334155, { ry: Math.PI });
    }
    const sweep = [0, 1].map((i) => mesh(g, new THREE.ConeGeometry(1.8, 7, 18, 1, true), new THREE.MeshBasicMaterial({ color: i ? 0xf472b6 : 0x93c5fd, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), i ? 4 : -4, 3.5, -3));
    a.push((t) => sweep.forEach((s, i) => (s.rotation.z = Math.sin(t * 0.9 + i * 3) * 0.35)));
  },
  pizzeria(g, a) {
    box(g, lam(0x9a3412), -5.6, 0, -6.2, 4.4, 2.8, 2);
    box(g, glow(0x1c0a00), -5.6, 0.9, -5.15, 2.2, 1.2, 0.1);
    const fire = box(g, glow(0xf97316), -5.6, 0.95, -5.05, 1.8, 0.6, 0.06);
    a.push((t) => (fire.scale.y = 0.4 + Math.abs(Math.sin(t * 8)) * 0.5));
    box(g, lam(0x92400e), 2, 0, -5, 8, 1.4, 1.2);
    for (let k = 0; k < 5; k++) box(g, lam(0xf5f0e0), 4.8, 1.4 + k * 0.28, -5, 1.5, 0.24, 1.1);
    for (const [x, z] of [[-5.4, 0], [5.4, 0.6]]) {
      mesh(g, new THREE.CylinderGeometry(1.6, 1.6, 0.18, 22), lam(0xf8fafc), x, 1.2, z);
      box(g, lam(0x475569), x, 0, z, 0.3, 1.1, 0.3);
      item(g, a, "pizza", x, z, 2.2, 0.7);
    }
    const bands = [0x2563eb, 0xdc2626, 0xf97316, 0x9333ea];
    bands.forEach((band, i) => {
      const f = fig(g, a, [-3.6, -6.8, 3.8, 6.8][i], i % 2 ? 2.2 : -2, 0x4d7c0f, { skin: 0x65a30d, hat: band, ry: i < 2 ? 1.2 : -1.2, wave: i === 1 });
      box(f, lam(0x854d0e), 0, 0.85, -0.4, 0.95, 0.95, 0.35);
    });
    fig(g, a, 0.4, -6.4, 0x991b1b, { skin: 0x9ca3af, hat: 0x6b7280 });
  },
  editorial(g, a) {
    for (const [x, z] of [[-6, -4], [-6, 0], [6, -4], [6, 0]]) {
      box(g, lam(0x92400e), x, 0.9, z, 2.6, 0.2, 1.5);
      for (const s of [-1.1, 1.1]) box(g, lam(0x44403c), x + s, 0, z, 0.15, 0.9, 1.3);
      box(g, lam(0x1f2937), x, 1.1, z - 0.3, 1.2, 0.9, 0.12);
      box(g, glow(0xbae6fd), x, 1.2, z - 0.22, 1, 0.7, 0.03);
      fig(g, a, x, z + 1.3, [0x0f766e, 0x9d174d, 0x1d4ed8, 0xa16207][(x > 0 ? 2 : 0) + (z ? 1 : 0)], { ry: Math.PI });
    }
    const rolls = [-2, 0, 2].map((x) => mesh(g, new THREE.CylinderGeometry(0.9, 0.9, 1.8, 18).rotateZ(Math.PI / 2), lam(x ? 0x475569 : 0xf5f5f4), x, 1.4, -6.2));
    a.push((t) => rolls.forEach((r, i) => (r.rotation.x = t * 4 * (i % 2 ? -1 : 1))));
    const pages = Array.from({ length: 12 }, () => box(g, lam(0xfefce8), 0, 0, 0, 0.6, 0.03, 0.8));
    a.push((t) => pages.forEach((p, i) => {
      const u = (t * 0.35 + i / 12) % 1;
      p.position.set(Math.sin(i * 2.4 + t) * 5, 5 - u * 4.6, -2 + Math.cos(i * 1.7 + t) * 3);
      p.rotation.set(Math.sin(t * 3 + i), t + i, 0);
    }));
    fig(g, a, 3.4, -4.6, 0x44403c, { hat: 0x15803d, wave: true });
    item(g, a, "book", -3.4, 2.4);
  },
  police(g, a) {
    for (let i = 0; i <= 10; i++) box(g, lam(0x334155), 2.4 + i * 0.6, 0, -3.6, 0.12, 3.6, 0.12);
    box(g, lam(0x334155), 5.4, 3.6, -3.6, 6.4, 0.2, 0.2);
    box(g, lam(0x64748b), 5.4, 0.5, -6.5, 4, 0.25, 1.2);
    fig(g, a, 5, -5.4, 0x7c3aed, { skin: 0xf1f5f9, hat: 0x16a34a });
    box(g, lam(0x92400e), -4.6, 0, -2.6, 4.6, 1.4, 1.4);
    box(g, lam(0xf8fafc), -5, 1.4, -2.6, 0.9, 0.1, 0.7);
    box(g, lam(0x8b5e3c), -4.6, 1.6, -7.2, 5.4, 3, 0.15);
    for (let i = 0; i < 6; i++) box(g, lam(0xfef3c7), -6.6 + i * 0.8, 2.3 + (i % 2) * 1.1, -7.05, 0.65, 0.85, 0.04);
    fig(g, a, -4.6, -4.2, 0x1e3a8a, { hat: 0x0f172a });
    fig(g, a, -6.6, 1.4, 0x1e3a8a, { hat: 0x0f172a, ry: 1.4, wave: true });
    const lamps = [-1, 1].map((s) => box(g, glow(s < 0 ? 0x2563eb : 0xef4444), s * 1.4, 4.8, -7.2, 1.2, 0.5, 0.3));
    a.push((t) => lamps.forEach((l, i) => (l.visible = Math.floor(t * 4) % 2 === i)));
    item(g, a, "suitcase", 5.6, 1.6);
  },
};

interface Built {
  lot: Lot;
  group: THREE.Group;
  interior: THREE.Group;
  fade: THREE.Mesh[];
  fadeMat: THREE.MeshLambertMaterial[];
  fadeSign: THREE.Object3D;
  doors: THREE.Mesh[];
  open: number;
  see: number;
  anim: Anim[];
}

export interface Cine {
  path?: Curve;
  id: VenueId;
  phase: "in" | "scene" | "out";
  t: number;
  lines: Line[];
  i: number;
  /** гараж: стоим внутри, пока открыт интерфейс */
  hold: boolean;
  from: { x: number; z: number; h: number };
  onArrive?: () => void;
  onDone?: () => void;
}

const IN = 2.8;
const OUT = 2;

type Pt = { x: number; z: number };
type Curve = [Pt, Pt, Pt, Pt];
function bezier([a, b, c, d]: Curve, t: number) {
  const u = 1 - t;
  const f = (k: "x" | "z") => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
  const df = (k: "x" | "z") => 3 * u * u * (b[k] - a[k]) + 6 * u * t * (c[k] - b[k]) + 3 * t * t * (d[k] - c[k]);
  return { x: f("x"), z: f("z"), dx: df("x"), dz: df("z") };
}
/** путь от машины через ворота к стоянке: начинается по её курсу, заканчивается прямо */
function entryPath(from: { x: number; z: number; h: number }, l: Lot): Curve {
  const park = { x: l.x, z: l.z + 0.6 };
  const approach = { x: l.x, z: Math.max(l.z + 9, Math.min(from.z, l.street - 1)) };
  const dir = { x: Math.sin(from.h), z: Math.cos(from.h) };
  const ahead = dir.x * (park.x - from.x) + dir.z * (park.z - from.z) > 0;
  const reach = Math.min(6, Math.hypot(approach.x - from.x, approach.z - from.z) * 0.6);
  const lead = ahead ? { x: from.x + dir.x * reach, z: from.z + dir.z * reach } : { x: from.x + (approach.x - from.x) * 0.5, z: from.z + (approach.z - from.z) * 0.5 };
  return [{ x: from.x, z: from.z }, lead, approach, park];
}

export class Venues {
  cine: Cine | null = null;
  private list = new Map<VenueId, Built>();
  private t = 0;

  /** высота пола внутри здания и на въездной плите; null — машина на улице */
  floorAt(x: number, z: number): number | null {
    for (const b of this.list.values()) {
      const l = b.lot;
      if (Math.abs(x - l.x) > LOT_W / 2 || z < l.z - LOT_D / 2) continue;
      const front = l.z + 7.5;
      if (z > front + 1.6) continue;
      const k = Math.min(1, Math.max(0, (front + 1.6 - z) / 1.6));
      return (b.group.position.y + 0.07) * k;
    }
    return null;
  }

  constructor(scene: THREE.Scene, lots: Lot[], ground: (x: number, z: number) => number) {
    for (const lot of lots) {
      const d = VENUES[lot.id];
      const group = new THREE.Group();
      group.position.set(lot.x, ground(lot.x, lot.z) + 0.16, lot.z);
      const fade: THREE.Mesh[] = [];
      const fadeMat = [d.wall, d.trim, 0x1f2937].map((c) => new THREE.MeshLambertMaterial({ color: c, transparent: true }));
      const solid = lam(d.wall);
      box(group, lam(d.floor), 0, -0.1, -1, 18, 0.12, 13);
      box(group, lam(0x6b7280), 0, -0.1, 6.5, 8, 0.12, 2);
      box(group, solid, 0, 0, -7.6, 18.4, 7, 0.4);
      box(group, solid, -9, 0, -1, 0.4, 7, 13.4);
      box(group, lam(d.trim), 0, 7, -7.6, 18.8, 0.4, 0.6);
      box(group, lam(d.trim), -9, 7, -1, 0.6, 0.4, 13.6);
      const f = (m: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
        const q = box(group, fadeMat[m], x, y, z, sx, sy, sz);
        q.castShadow = true;
        fade.push(q);
        return q;
      };
      // передняя и правая стены, крыша — тают вблизи
      for (const s of [-1, 1]) {
        f(0, s * 6.25, 0, 5.3, 5.5, 7, 0.4);
        for (const x of [-1.4, 1.4]) box(group, glow(0xfde68a), s * 6.25 + x, 1.6, 5.52, 1.7, 2.2, 0.05).userData.win = true;
      }
      for (const q of group.children.filter((c) => c.userData.win) as THREE.Mesh[]) fade.push(q);
      f(0, 0, 5, 5.3, 7, 2, 0.4);
      f(1, 0, 4.7, 5.55, 7.6, 0.35, 0.3);
      f(0, 9, 0, -1, 0.4, 7, 13);
      f(2, 0, 7, -1, 18, 0.4, 13);
      f(1, 0, 7.4, 5.3, 18.6, 0.5, 0.5);
      f(1, 9.1, 7.4, -1, 0.5, 0.5, 13.2);
      // надстройки на крыше делают силуэт узнаваемым
      if (lot.id === "mansion") {
        for (const x of [-7, 7]) {
          const c = mesh(group, new THREE.ConeGeometry(1.8, 3.6, 4), fadeMat[2], x, 9.6, 3);
          fade.push(c);
          f(0, x, 7.4, 3, 2, 0.8, 2);
        }
      } else if (lot.id === "hangar") {
        const dome = mesh(group, new THREE.SphereGeometry(5, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), fadeMat[0], 0, 7.3, -1);
        fade.push(dome);
      } else if (lot.id === "studio" || lot.id === "editorial") {
        f(2, -5, 7.4, -3, 0.3, 5, 0.3);
        for (let k = 0; k < 3; k++) f(1, -5, 8.6 + k * 1.2, -3, 2 - k * 0.5, 0.14, 0.14);
      } else if (lot.id === "lab") {
        const dome = mesh(group, new THREE.SphereGeometry(3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), fadeMat[1], -4, 7.3, -2);
        fade.push(dome);
      } else if (lot.id === "police") {
        f(1, -6, 7.4, 2, 1.6, 0.7, 0.8);
      } else f(2, 4, 7.4, -3, 2.4, 1.6, 2.4);
      const fadeSign = signBoard(d.sign, "#" + d.trim.toString(16).padStart(6, "0"), "", 7);
      // у вывески на стене столбы не нужны
      fadeSign.position.set(0, 2.5, 5.8);
      fadeSign.children.slice(2).forEach((c) => (c.visible = false));
      group.add(fadeSign);
      const doors = [-1, 1].map((s) => box(group, lam(0x9ca3af), s * 1.75, 0, 5.25, 3.5, 5, 0.2));
      for (const door of doors) for (let k = 1; k < 5; k++) box(door, lam(0x4b5563), 0, k / 5 - 0.5, 0.52, 1, 0.02, 0.1);
      const interior = new THREE.Group();
      const anim: Anim[] = [];
      INTERIOR[lot.id](interior, anim);
      group.add(interior);
      scene.add(group);
      this.list.set(lot.id, { lot, group, interior, fade, fadeMat, fadeSign, doors, open: 0, see: 0, anim });
    }
  }

  has(id: VenueId) {
    return this.list.has(id);
  }

  /** точка на проезжей части напротив ворот */
  entrance(id: VenueId) {
    const l = this.list.get(id)!.lot;
    return { x: l.x, z: l.street - 2.6 };
  }

  /** машина на подъезде к воротам */
  atGate(id: VenueId, x: number, z: number) {
    const l = this.list.get(id)!.lot;
    return Math.abs(x - l.x) < 4.5 && z > l.z + 4.5 && z < l.street - 0.5;
  }

  play(id: VenueId, car: { x: number; z: number; h: number }, o: { lines?: Line[]; hold?: boolean; onArrive?: () => void; onDone?: () => void }) {
    this.cine = { id, phase: "in", t: 0, lines: o.lines ?? [], i: 0, hold: !!o.hold, from: { x: car.x, z: car.z, h: car.h }, onArrive: o.onArrive, onDone: o.onDone };
  }

  /** выехать из здания */
  release() {
    const c = this.cine;
    if (!c || c.phase === "out") return;
    c.phase = "out";
    c.t = 0;
  }

  next(speak: (line: Line) => void) {
    const c = this.cine;
    if (!c || c.phase !== "scene" || c.hold) return;
    c.i++;
    c.t = 0;
    if (c.i >= c.lines.length) this.release();
    else speak(c.lines[c.i]);
  }

  cancel() {
    this.cine = null;
  }

  update(dt: number, camera: { x: number; z: number }, car: { x: number; z: number; h: number; vx: number; vz: number; speed: number }, speak: (line: Line) => void) {
    this.t += dt;
    const c = this.cine;
    if (c) {
      const b = this.list.get(c.id)!;
      const { x, street, z } = b.lot;
      car.vx = car.vz = car.speed = 0;
      c.t += dt;
      if (c.phase === "in") {
        if (!c.path) c.path = entryPath(c.from, b.lot);
        const u = Math.min(1, c.t / IN);
        // стартуем уже с ходом и плавно тормозим на месте, без остановки в воротах
        const s = u + u * u - u * u * u;
        const p = bezier(c.path, s);
        car.x = p.x;
        car.z = p.z;
        const k = Math.min(1, u / 0.3);
        const want = Math.atan2(p.dx, p.dz);
        const diff = Math.atan2(Math.sin(want - c.from.h), Math.cos(want - c.from.h));
        car.h = u >= 1 ? Math.PI : c.from.h + diff * k * k * (3 - 2 * k);
        if (u >= 1) {
          c.phase = "scene";
          c.t = 0;
          c.onArrive?.();
          if (c.lines.length) speak(c.lines[0]);
          else if (!c.hold) this.release();
        }
      } else if (c.phase === "scene") {
        if (!c.hold && c.t > Math.max(3.4, c.lines[c.i]?.[1].length * 0.075)) this.next(speak);
      } else {
        // выезжаем задним ходом одной дугой и встаём вдоль улицы
        const out: Curve = [{ x, z: z + 0.6 }, { x, z: z + 7 }, { x, z: street - 2.6 }, { x: x - 6, z: street - 2.6 }];
        const u = Math.min(1, c.t / OUT);
        const p = bezier(out, u * u * (3 - 2 * u));
        car.x = p.x;
        car.z = p.z;
        car.h = u >= 1 ? Math.PI / 2 : Math.atan2(-p.dx, -p.dz);
        if (u >= 1) {
          this.cine = null;
          c.onDone?.();
        }
      }
    }
    for (const b of this.list.values()) {
      const d = Math.hypot(camera.x - b.lot.x, camera.z - b.lot.z);
      b.group.visible = d < 130;
      if (!b.group.visible) continue;
      const active = this.cine?.id === b.lot.id;
      const inside = active || (Math.abs(car.x - b.lot.x) < 9 && car.z > b.lot.z - 7 && car.z < b.lot.z + 6);
      const near = Math.hypot(car.x - b.lot.x, car.z - b.lot.z - 6) < 16;
      b.open += ((near || active ? 1 : 0) - b.open) * Math.min(1, dt * 4);
      b.see += ((inside ? 1 : 0) - b.see) * Math.min(1, dt * 3);
      b.doors.forEach((door, i) => (door.position.x = (i ? 1 : -1) * (1.75 + b.open * 3.3)));
      const opacity = 1 - b.see * 0.93;
      for (const m of b.fadeMat) m.opacity = opacity;
      for (const q of b.fade) {
        if (q.userData.win) q.visible = opacity > 0.6;
        q.castShadow = opacity > 0.6;
      }
      for (const door of b.doors) door.visible = b.see < 0.5;
      b.fadeSign.visible = b.see < 0.4;
      b.interior.visible = d < 60 || b.see > 0.1;
      if (b.interior.visible) for (const f of b.anim) f(this.t);
    }
  }
}
