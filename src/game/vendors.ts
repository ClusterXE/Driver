// Уличные точки: фрукты, фастфуд, кофе, мороженое, цветы. Подъехал, взял с собой, потом пригодится.
import * as THREE from "three";
import type { Game } from "./engine";
import { addKarma } from "./karma";
import { height } from "./map";
import { project } from "./nav";

export interface Good {
  id: string;
  name: string;
  price: number;
  color: number;
  effect: string;
}

export const GOODS: Record<string, Good> = {
  apple: { id: "apple", name: "Яблоко", price: 40, color: 0xe0372f, effect: "клиенту приятно: настроение +8" },
  banana: { id: "banana", name: "Бананы", price: 90, color: 0xffd53b, effect: "перекус: нитро +40%" },
  melon: { id: "melon", name: "Арбуз", price: 250, color: 0x3f9b46, effect: "подарок клиенту: настроение +18" },
  burger: { id: "burger", name: "Бургер", price: 220, color: 0xc98a45, effect: "сытый водитель: нитро +100%" },
  fries: { id: "fries", name: "Картошка", price: 150, color: 0xf2c14e, effect: "угостить: настроение +12" },
  coffee: { id: "coffee", name: "Капучино", price: 180, color: 0x7a4b2b, effect: "бодрость: опоздание +20 с запаса" },
  water: { id: "water", name: "Вода", price: 60, color: 0x6fc7ff, effect: "угостить: настроение +6" },
  icecream: { id: "icecream", name: "Мороженое", price: 120, color: 0xffa6c9, effect: "клиент добреет: настроение +14" },
  flowers: { id: "flowers", name: "Букет", price: 400, color: 0xd65ad1, effect: "сюрприз: настроение +25, оценка +0.3" },
};

export interface Vendor {
  id: string;
  title: string;
  sign: string;
  goods: string[];
  at: [number, number];
  side: 1 | -1;
  color: number;
}

export const VENDORS: Vendor[] = [
  { id: "fruit1", title: "Фрукты и овощи", sign: "ФРУКТЫ · ОВОЩИ", goods: ["apple", "banana", "melon"], at: [-38, 0], side: 1, color: 0x2f8f46 },
  { id: "fast1", title: "Фастфуд «Бургер-окно»", sign: "БУРГЕРЫ", goods: ["burger", "fries", "water"], at: [28, 56], side: -1, color: 0xd5372c },
  { id: "coffee1", title: "Кофейный киоск", sign: "КОФЕ", goods: ["coffee", "water", "apple"], at: [-92, -124], side: 1, color: 0x6b4427 },
  { id: "ice1", title: "Мороженое", sign: "МОРОЖЕНОЕ", goods: ["icecream", "water"], at: [-24, 120], side: -1, color: 0x3aa6d9 },
  { id: "flower1", title: "Цветочный ларёк", sign: "ЦВЕТЫ", goods: ["flowers", "apple"], at: [92, -68], side: 1, color: 0x9a3f96 },
  { id: "fruit2", title: "Деревенская лавка", sign: "С ГРЯДКИ", goods: ["apple", "melon", "banana"], at: [462, 80], side: -1, color: 0x8a6a2f },
  { id: "fast2", title: "Придорожная шаурма", sign: "ШАУРМА · ГРИЛЬ", goods: ["burger", "coffee", "water"], at: [160, 56], side: 1, color: 0xc7651f },
  { id: "coffee2", title: "Кофе навынос", sign: "КОФЕ С СОБОЙ", goods: ["coffee", "fries", "icecream"], at: [-148, 120], side: -1, color: 0x31544a },
];

function signTexture(text: string, bg: number) {
  const cv = document.createElement("canvas");
  cv.width = 320;
  cv.height = 72;
  const g = cv.getContext("2d")!;
  g.fillStyle = `#${bg.toString(16).padStart(6, "0")}`;
  g.fillRect(0, 0, 320, 72);
  g.strokeStyle = "#fff";
  g.lineWidth = 5;
  g.strokeRect(5, 5, 310, 62);
  g.fillStyle = "#fff";
  g.font = "700 34px 'Roboto Condensed', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 160, 38, 290);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Vendors {
  near: Vendor | null = null;
  private game: Game;
  private spots = new Map<string, { x: number; z: number; ring: THREE.Mesh }>();
  private flying: { m: THREE.Mesh; from: THREE.Vector3; t: number }[] = [];

  constructor(game: Game) {
    this.game = game;
    for (const v of VENDORS) this.build(v);
  }

  private build(v: Vendor) {
    const pr = project({ x: v.at[0], z: v.at[1] });
    const nx = -pr.dz * v.side;
    const nz = pr.dx * v.side;
    const x = v.at[0] + nx * 7;
    const z = v.at[1] + nz * 7;
    const g = new THREE.Group();
    const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    // прилавок смотрит на дорогу (+Z)
    add(new THREE.BoxGeometry(3.6, 1, 1.3), lam(0x9a6b42), 0, 0.5, 0);
    add(new THREE.BoxGeometry(3.8, 0.12, 1.5), lam(0xe8dcc4), 0, 1.05, 0);
    for (const sx of [-1.75, 1.75]) add(new THREE.BoxGeometry(0.14, 3, 0.14), lam(0x4a3526), sx, 1.5, -0.6);
    for (let i = 0; i < 8; i++) add(new THREE.BoxGeometry(0.48, 0.14, 1.9), lam(i % 2 ? 0xf5f1e8 : v.color), -1.68 + i * 0.48, 2.85, 0.05).rotation.x = 0.24;
    const sign = add(new THREE.PlaneGeometry(3.8, 0.86), new THREE.MeshBasicMaterial({ map: signTexture(v.sign, v.color), side: THREE.DoubleSide }), 0, 3.55, -0.4);
    v.goods.forEach((id, k) => {
      const good = GOODS[id];
      for (let i = 0; i < 6; i++) {
        const geo = id === "coffee" || id === "water" || id === "fries" ? new THREE.CylinderGeometry(0.14, 0.11, 0.36, 8) : id === "banana" ? new THREE.BoxGeometry(0.34, 0.14, 0.16) : new THREE.IcosahedronGeometry(id === "melon" ? 0.24 : 0.16, 1);
        add(geo, lam(good.color), -1.4 + k * 1.2 + (i % 3) * 0.3, 1.25 + (i > 2 ? 0.2 : 0), 0.25 - (i > 2 ? 0.3 : 0));
      }
    });
    add(new THREE.BoxGeometry(0.6, 1.1, 0.35), lam(0xf5f1e8), 0.3, 1.45, -0.8);
    add(new THREE.BoxGeometry(0.4, 0.4, 0.4), lam(0xe9b893), 0.3, 2.2, -0.8);
    g.position.set(x, height(x, z) + 0.15, z);
    g.rotation.y = Math.atan2(-nx, -nz);
    // вывеска всегда развёрнута к камере
    sign.rotation.y = Math.PI / 4 - g.rotation.y;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.1, 6, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }));
    ring.position.set(v.at[0] + nx * 3.4, height(v.at[0], v.at[1]) + 0.3, v.at[1] + nz * 3.4);
    this.game.scene.add(g, ring);
    // декор и кафе не должны стоять поверх лавки
    this.spots.set(v.id, { x, z, ring });
  }

  update(_dt: number) {
    const g = this.game;
    const pl = g.player;
    const free = Math.abs(pl.speed) < 2 && !g.races.active;
    this.near = free ? VENDORS.find((v) => Math.hypot(this.spots.get(v.id)!.x - pl.x, this.spots.get(v.id)!.z - pl.z) < 9) ?? null : null;
  }

  animate(dt: number, time: number) {
    for (const s of this.spots.values()) s.ring.scale.setScalar(1 + Math.sin(time * 3) * 0.08);
    for (const f of [...this.flying]) {
      f.t += dt * 1.6;
      const pl = this.game.player;
      const to = new THREE.Vector3(pl.x, this.game.carY + 1.4, pl.z);
      f.m.position.lerpVectors(f.from, to, Math.min(1, f.t));
      f.m.position.y += Math.sin(Math.min(1, f.t) * Math.PI) * 3;
      f.m.rotation.x += dt * 7;
      if (f.t >= 1) {
        this.game.scene.remove(f.m);
        this.flying.splice(this.flying.indexOf(f), 1);
        this.game.audio.play("door");
      }
    }
  }

  buy(id: string) {
    const g = this.game;
    const v = this.near;
    const good = GOODS[id];
    if (!v || !good) return;
    const have = g.save.bag[id] ?? 0;
    if (have >= 3) return g.toast(`${good.name}: в салоне уже три штуки`, "info");
    if (g.save.money < good.price) return g.toast("Недостаточно денег", "bad");
    g.save.money -= good.price;
    g.save.bag = { ...g.save.bag, [id]: have + 1 };
    const spot = this.spots.get(v.id)!;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshLambertMaterial({ color: good.color }));
    const from = new THREE.Vector3(spot.x, height(spot.x, spot.z) + 1.6, spot.z);
    m.position.copy(from);
    g.scene.add(m);
    this.flying.push({ m, from, t: 0 });
    g.audio.play("cash");
    g.toast(`${good.name} в салоне · −${good.price} ₽`, "good");
    g.persist();
  }

  use(id: string) {
    const g = this.game;
    const good = GOODS[id];
    const have = g.save.bag[id] ?? 0;
    if (!good || have < 1) return;
    const ride = g.ride?.phase === "riding" ? g.ride : null;
    const treat: Record<string, number> = { apple: 8, melon: 18, fries: 12, water: 6, icecream: 14, flowers: 25 };
    if (treat[id]) {
      if (!ride) return g.toast("Угощать пока некого: дождитесь пассажира", "info");
      g.chat.mood = Math.min(100, g.chat.mood + treat[id]);
      if (id === "flowers") ride.score = Math.min(5, ride.score + 0.3);
      addKarma(g.save, id === "flowers" || id === "melon" ? 3 : 1);
      g.toast(`${ride.order.name} благодарит: ${good.name.toLowerCase()}`, "good");
    } else if (id === "coffee") {
      if (ride) ride.order.eta += 20;
      g.nitro = Math.min(g.nitroCap, g.nitro + 30);
      g.toast("Кофе бодрит: можно не спешить", "good");
    } else {
      g.nitro = Math.min(g.nitroCap, g.nitro + g.nitroCap * (id === "burger" ? 1 : 0.4));
      g.toast(`${good.name}: силы и нитро восстановлены`, "good");
    }
    g.save.bag = { ...g.save.bag, [id]: have - 1 };
    g.persist();
  }
}
