// Гараж: покраска, обвес, чип-тюнинг и трофеи за спецзадания.
import * as THREE from "three";
import type { CarMesh } from "./assets";

export type Slot = "spoiler" | "roof" | "neon" | "rims" | "decal" | "horn";
export const SLOT_NAMES: Record<Slot, string> = { spoiler: "Корма", roof: "Крыша", neon: "Неон", rims: "Диски", decal: "Наклейки", horn: "Клаксон" };

export interface Perk {
  speed?: number;
  accel?: number;
  grip?: number;
  brake?: number;
  comfort?: number;
  mult?: number;
}

export interface Part {
  id: string;
  slot: Slot;
  name: string;
  icon: string;
  price: number;
  /** id задания, за которое выдаётся бесплатно */
  reward?: string;
  perk?: Perk;
}

export interface Paint {
  id: string;
  name: string;
  color: number;
  price: number;
  reward?: string;
}

export interface Look {
  paint?: string;
  stage?: number;
  plate?: string;
  spoiler?: string;
  roof?: string;
  neon?: string;
  rims?: string;
  decal?: string;
  horn?: string;
  /** настройка шасси: каждое значение от −2 до 2 */
  setup?: { gear: number; susp: number; tire: number };
}

export const PAINTS: Paint[] = [
  { id: "stock", name: "Заводской", color: -1, price: 0 },
  { id: "red", name: "Вишня", color: 0xc81e2f, price: 600 },
  { id: "blue", name: "Океан", color: 0x1d63d8, price: 600 },
  { id: "green", name: "Мята", color: 0x2ec98a, price: 600 },
  { id: "orange", name: "Мандарин", color: 0xf97316, price: 600 },
  { id: "white", name: "Зефир", color: 0xf1f5f9, price: 800 },
  { id: "black", name: "Антрацит", color: 0x23272f, price: 800 },
  { id: "pink", name: "Фламинго", color: 0xf472b6, price: 1200 },
  { id: "violet", name: "Ультрафиолет", color: 0x7c3aed, price: 1200 },
  { id: "lime", name: "Кислотный лайм", color: 0xa3e635, price: 1500 },
  { id: "chrome", name: "Хром", color: 0x9fb4c7, price: 6000 },
  { id: "slime", name: "Эктоплазма", color: 0x4dffa0, price: 0, reward: "ghosts" },
  { id: "gold", name: "Золото героя", color: 0xe9b308, price: 0, reward: "hero" },
  { id: "don", name: "Бордо дона", color: 0x5b0f1c, price: 0, reward: "mafia" },
];

export const PARTS: Part[] = [
  { id: "sp_sport", slot: "spoiler", name: "Спорт-антикрыло", icon: "🪽", price: 2500, perk: { grip: 0.6 } },
  { id: "sp_duck", slot: "spoiler", name: "«Утиный хвост»", icon: "🦆", price: 1400, perk: { speed: 0.5 } },
  { id: "sp_dino", slot: "spoiler", name: "Хребет ти-рекса", icon: "🦖", price: 0, reward: "dino", perk: { accel: 1.2 } },
  { id: "sp_bat", slot: "spoiler", name: "Крылья летучей мыши", icon: "🦇", price: 0, reward: "batman", perk: { grip: 1, speed: 0.5 } },
  { id: "sp_cape", slot: "spoiler", name: "Супер-плащ", icon: "🦸", price: 0, reward: "super", perk: { comfort: 0.15 } },
  { id: "sp_marseille", slot: "spoiler", name: "Марсельское крыло", icon: "🏁", price: 0, reward: "taxi", perk: { speed: 1.5 } },

  { id: "rf_rack", slot: "roof", name: "Багажник с чемоданами", icon: "🧳", price: 900, perk: { mult: 0.03 } },
  { id: "rf_surf", slot: "roof", name: "Доска для сёрфа", icon: "🏄", price: 1800, perk: { mult: 0.04 } },
  { id: "rf_duck", slot: "roof", name: "Резиновая утка", icon: "🐥", price: 3000, perk: { mult: 0.05 } },
  { id: "rf_ghost", slot: "roof", name: "Протонный ранец", icon: "👻", price: 0, reward: "ghosts", perk: { mult: 0.08 } },
  { id: "rf_siren", slot: "roof", name: "Геройская мигалка", icon: "🚨", price: 0, reward: "hero", perk: { mult: 0.1 } },
  { id: "rf_pizza", slot: "roof", name: "Гигантская пицца", icon: "🍕", price: 0, reward: "turtles", perk: { mult: 0.06 } },
  { id: "rf_cat", slot: "roof", name: "Кошачьи ушки", icon: "🐈", price: 0, reward: "case_cat", perk: { mult: 0.05 } },
  { id: "rf_bag", slot: "roof", name: "Чемодан учёного", icon: "💼", price: 0, reward: "case_bag", perk: { accel: 0.6 } },
  { id: "rf_lamp", slot: "roof", name: "Возвращённый фонарь", icon: "🏮", price: 0, reward: "case_van", perk: { comfort: 0.1 } },

  { id: "ne_cyan", slot: "neon", name: "Бирюзовый неон", icon: "💠", price: 1500, perk: { mult: 0.02 } },
  { id: "ne_pink", slot: "neon", name: "Розовый неон", icon: "🌸", price: 1500, perk: { mult: 0.02 } },
  { id: "ne_orange", slot: "neon", name: "Янтарный неон", icon: "🔶", price: 1500, perk: { mult: 0.02 } },
  { id: "ne_ufo", slot: "neon", name: "Антиграв пришельцев", icon: "🛸", price: 0, reward: "aliens", perk: { accel: 1, comfort: 0.1 } },

  { id: "rm_white", slot: "rims", name: "Белые диски", icon: "⚪", price: 700 },
  { id: "rm_red", slot: "rims", name: "Красные диски", icon: "🔴", price: 900 },
  { id: "rm_gold", slot: "rims", name: "Золотые диски", icon: "🟡", price: 4000, perk: { mult: 0.03 } },

  { id: "dc_stripes", slot: "decal", name: "Гоночные полосы", icon: "🏎️", price: 800 },
  { id: "dc_checker", slot: "decal", name: "Шашечки", icon: "🚖", price: 1000, perk: { mult: 0.02 } },
  { id: "dc_flames", slot: "decal", name: "Языки пламени", icon: "🔥", price: 2200, perk: { accel: 0.4 } },
  { id: "dc_web", slot: "decal", name: "Паутина", icon: "🕷️", price: 0, reward: "spider", perk: { grip: 1.2 } },

  { id: "hr_melody", slot: "horn", name: "Весёлая мелодия", icon: "🎺", price: 1000 },
  { id: "hr_roar", slot: "horn", name: "Рёв динозавра", icon: "📢", price: 0, reward: "dino" },
  { id: "hr_wail", slot: "horn", name: "Вой ловца", icon: "📣", price: 0, reward: "ghost" },
];

/** что получает водитель за задание */
export const rewardsFor = (mission: string) => [
  ...PAINTS.filter((p) => p.reward === mission).map((p) => `краска «${p.name}»`),
  ...PARTS.filter((p) => p.reward === mission).map((p) => `${p.icon} ${p.name}`),
];

export const TUNE_STAGES = [
  { name: "Сток", cost: 0, desc: "Как с завода" },
  { name: "Stage 1", cost: 3500, desc: "+5% разгон и скорость" },
  { name: "Stage 2", cost: 8000, desc: "+10% разгон и скорость, +торможение" },
  { name: "Stage 3", cost: 18000, desc: "+16% всё, турбо-свист" },
];
const STAGE_K = [1, 1.05, 1.1, 1.16];

/** характеристики машины с учётом тюнинга и обвеса */
export function tuned<T extends { maxSpeed: number; accel: number; brake: number; grip: number; comfort: number; mult: number }>(car: T, look: Look | undefined): T {
  if (!look) return car;
  const k = STAGE_K[look.stage ?? 0];
  const out = { ...car, maxSpeed: car.maxSpeed * k, accel: car.accel * k, brake: car.brake * (look.stage && look.stage > 1 ? k : 1) };
  for (const id of [look.spoiler, look.roof, look.neon, look.rims, look.decal, look.horn]) {
    const p = PARTS.find((q) => q.id === id)?.perk;
    if (!p) continue;
    out.maxSpeed += p.speed ?? 0;
    out.accel += p.accel ?? 0;
    out.grip += p.grip ?? 0;
    out.brake += p.brake ?? 0;
    out.comfort = Math.min(0.85, out.comfort + (p.comfort ?? 0));
    out.mult = Math.round((out.mult + (p.mult ?? 0)) * 100) / 100;
  }
  if (look.setup) {
    const { gear, susp, tire } = look.setup;
    out.maxSpeed *= 1 + gear * 0.035;
    out.accel *= 1 - gear * 0.055;
    out.comfort = Math.max(0, Math.min(0.85, out.comfort - susp * 0.05));
    out.grip += susp * 0.45 + tire * 0.6;
  }
  return out;
}

export const perkText = (p?: Perk) =>
  !p ? "только красота" : [
    p.speed && `+${Math.round(p.speed * 3.6)} км/ч`,
    p.accel && `+${p.accel} разгон`,
    p.grip && `+${p.grip} сцепление`,
    p.comfort && `+${Math.round(p.comfort * 100)}% комфорт`,
    p.mult && `тариф +${p.mult.toFixed(2)}`,
  ].filter(Boolean).join(", ");

// ---------- внешний вид ----------
const hsl = { h: 0, s: 0, l: 0 };
const tmp = new THREE.Color();

/** перекрашиваем преобладающий цвет кузова */
function repaint(body: THREE.Object3D, color: number) {
  const meshes: THREE.Mesh[] = [];
  body.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
  const hues = new Array(12).fill(0);
  let light = 0;
  let total = 0;
  const weigh = (c: THREE.Color, w: number) => {
    c.getHSL(hsl);
    total += w;
    if (hsl.s > 0.35 && hsl.l > 0.08 && hsl.l < 0.8) hues[Math.floor(hsl.h * 12) % 12] += w;
    else if (hsl.l > 0.5) light += w;
  };
  const volume = (m: THREE.Mesh) => {
    m.geometry.computeBoundingBox();
    const s = m.geometry.boundingBox!.getSize(new THREE.Vector3());
    return s.x * s.y * s.z + 0.01;
  };
  for (const m of meshes) {
    const attr = m.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
    if (attr) for (let i = 0; i < attr.count; i++) weigh(tmp.setRGB(attr.getX(i), attr.getY(i), attr.getZ(i)), 1);
    else weigh((m.material as THREE.MeshLambertMaterial).color, volume(m) * 100);
  }
  const best = hues.indexOf(Math.max(...hues));
  const usePale = hues[best] < light * 0.25 || hues[best] < total * 0.04;
  const target = new THREE.Color(color);
  const match = (c: THREE.Color) => {
    c.getHSL(hsl);
    if (usePale) return hsl.l > 0.5 && hsl.s <= 0.35;
    const h = Math.floor(hsl.h * 12) % 12;
    return hsl.s > 0.35 && (h === best || h === (best + 1) % 12 || h === (best + 11) % 12) && hsl.l > 0.06;
  };
  for (const m of meshes) {
    const attr = m.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
    if (attr) {
      m.geometry = m.geometry.clone();
      const c = m.geometry.getAttribute("color") as THREE.BufferAttribute;
      for (let i = 0; i < c.count; i++) {
        if (!match(tmp.setRGB(c.getX(i), c.getY(i), c.getZ(i)))) continue;
        const shade = Math.min(1.25, 0.55 + hsl.l);
        c.setXYZ(i, target.r * shade, target.g * shade, target.b * shade);
      }
    } else {
      const mat = m.material as THREE.MeshLambertMaterial;
      if (match(tmp.copy(mat.color))) {
        const next = mat.clone();
        next.color.copy(target);
        m.material = next;
      }
    }
  }
}

function plateTexture(text: string) {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 64;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#f8fafc";
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = "#111827";
  g.lineWidth = 6;
  g.strokeRect(3, 3, 250, 58);
  g.fillStyle = "#111827";
  g.font = "bold 40px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text.toUpperCase(), 128, 34, 236);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function applyLook(car: CarMesh, look: Look | undefined) {
  if (!look) return;
  const paint = PAINTS.find((p) => p.id === look.paint);
  if (paint && paint.color >= 0) repaint(car.body, paint.color);

  car.group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(car.body);
  const inv = car.body.matrixWorld.clone().invert();
  bounds.applyMatrix4(inv);
  const size = bounds.getSize(new THREE.Vector3());
  const c = bounds.getCenter(new THREE.Vector3());
  const { min, max } = bounds;
  const extra = new THREE.Group();
  const lam = (color: number) => new THREE.MeshLambertMaterial({ color });
  const glow = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    extra.add(m);
    return m;
  };
  const box = (color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, mat?: THREE.Material) => add(new THREE.BoxGeometry(sx, sy, sz), mat ?? lam(color), x, y, z);

  const tail = min.z + 0.25;
  const waist = min.y + size.y * 0.66;
  const w = size.x;
  switch (look.spoiler) {
    case "sp_sport":
    case "sp_marseille": {
      const color = look.spoiler === "sp_marseille" ? 0xf8fafc : 0x1f2937;
      box(color, 0, waist + 0.6, tail, w * 1.05, 0.12, 0.55);
      for (const s of [-0.32, 0.32]) box(color, s * w, waist + 0.3, tail, 0.12, 0.6, 0.2);
      if (look.spoiler === "sp_marseille") for (const s of [-0.52, 0.52]) box(0x2563eb, s * w, waist + 0.66, tail, 0.1, 0.4, 0.65);
      break;
    }
    case "sp_duck":
      box(0x111827, 0, waist + 0.1, tail - 0.1, w * 0.9, 0.18, 0.5).rotation.x = 0.45;
      break;
    case "sp_dino":
      for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(0.2, 0.7 - Math.abs(i - 2) * 0.08, 4), lam(0xf5f0dc), 0, (i < 1 ? waist + 0.2 : max.y + 0.15), min.z + 0.3 + i * size.z * 0.11);
      break;
    case "sp_bat":
      for (const s of [-1, 1]) {
        box(0x111111, s * w * 0.38, waist + 0.55, tail + 0.15, 0.12, 1.1, 0.7).rotation.z = -s * 0.35;
        add(new THREE.ConeGeometry(0.14, 0.6, 4), lam(0x111111), s * w * 0.6, waist + 1.25, tail + 0.15).rotation.z = -s * 0.35;
      }
      break;
    case "sp_cape":
      box(0xdc2626, 0, waist + 0.2, min.z - 0.45, w * 0.85, 0.08, 1.2).rotation.x = -0.4;
      box(0xfacc15, 0, waist + 0.27, min.z - 0.4, w * 0.3, 0.08, 0.5).rotation.x = -0.4;
      break;
  }

  const ry = max.y + 0.05;
  switch (look.roof) {
    case "rf_rack":
      box(0x334155, c.x, ry, c.z, w * 0.7, 0.08, size.z * 0.36);
      box(0x92400e, c.x - 0.3, ry + 0.25, c.z - 0.2, 0.8, 0.4, 0.9);
      box(0x1d4ed8, c.x + 0.45, ry + 0.2, c.z + 0.2, 0.6, 0.3, 0.7);
      break;
    case "rf_surf":
      box(0x22d3ee, c.x + 0.25, ry + 0.14, c.z, 0.75, 0.14, size.z * 0.8);
      box(0xfacc15, c.x + 0.25, ry + 0.22, c.z, 0.16, 0.06, size.z * 0.78);
      break;
    case "rf_duck":
      add(new THREE.SphereGeometry(0.55, 12, 10), lam(0xfacc15), 0, ry + 0.45, c.z - 0.1).scale.set(1, 0.85, 1.2);
      add(new THREE.SphereGeometry(0.34, 12, 10), lam(0xfacc15), 0, ry + 1.05, c.z + 0.3);
      box(0xf97316, 0, ry + 1, c.z + 0.68, 0.3, 0.12, 0.25);
      for (const s of [-0.16, 0.16]) box(0x111111, s, ry + 1.14, c.z + 0.6, 0.08, 0.08, 0.06);
      break;
    case "rf_ghost":
      for (const s of [-0.4, 0.4]) {
        box(0x334155, s, ry + 0.35, c.z, 0.55, 0.65, 0.5);
        box(0x1f2937, s, ry + 0.45, c.z + 0.6, 0.14, 0.14, 0.8);
        box(0, s, ry + 0.45, c.z + 1.02, 0.18, 0.18, 0.1, glow(0x4dffa0));
      }
      break;
    case "rf_siren":
      box(0x1f2937, 0, ry + 0.08, c.z, w * 0.7, 0.16, 0.45);
      box(0, -w * 0.2, ry + 0.3, c.z, w * 0.28, 0.28, 0.4, glow(0xef4444));
      box(0, w * 0.2, ry + 0.3, c.z, w * 0.28, 0.28, 0.4, glow(0x3b82f6));
      break;
    case "rf_pizza":
      add(new THREE.CylinderGeometry(1.1, 1.1, 0.18, 24), lam(0xe0a352), 0, ry + 0.14, c.z);
      add(new THREE.CylinderGeometry(0.95, 0.95, 0.2, 24), lam(0xfbd14b), 0, ry + 0.17, c.z);
      for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10), lam(0xc2321f), Math.cos(i) * 0.6, ry + 0.3, c.z + Math.sin(i) * 0.6);
      break;
    case "rf_cat":
      for (const s of [-1, 1]) {
        add(new THREE.ConeGeometry(0.32, 0.65, 4), lam(0x1f2937), s * w * 0.28, ry + 0.3, c.z + 0.3);
        add(new THREE.ConeGeometry(0.17, 0.4, 4), lam(0xf9a8d4), s * w * 0.28, ry + 0.27, c.z + 0.42);
      }
      break;
    case "rf_bag":
      box(0x78350f, 0, ry + 0.4, c.z, 1.2, 0.75, 0.55);
      box(0x1f2937, 0, ry + 0.87, c.z, 0.45, 0.18, 0.12);
      box(0xfacc15, 0, ry + 0.45, c.z + 0.29, 0.2, 0.2, 0.04);
      break;
    case "rf_lamp":
      box(0x1f2937, 0, ry + 0.45, c.z - 0.4, 0.14, 0.9, 0.14);
      add(new THREE.SphereGeometry(0.35, 12, 10), glow(0xffe08a), 0, ry + 1.15, c.z - 0.4);
      break;
  }

  const neon: Record<string, number> = { ne_cyan: 0x22d3ee, ne_pink: 0xf472b6, ne_orange: 0xfb923c, ne_ufo: 0x6bff8f };
  if (look.neon && neon[look.neon] !== undefined) {
    const color = neon[look.neon];
    add(new THREE.PlaneGeometry(w * 1.55, size.z * 1.18).rotateX(-Math.PI / 2), glow(color, 0.3), 0, 0.09, c.z).castShadow = false;
    for (const s of [-0.5, 0.5]) box(0, s * w, min.y + 0.22, c.z, 0.08, 0.08, size.z * 0.72, glow(color));
    if (look.neon === "ne_ufo") add(new THREE.TorusGeometry(w * 0.85, 0.07, 6, 32).rotateX(Math.PI / 2), glow(0xc084fc), 0, 0.14, c.z);
  }

  if (look.decal === "dc_stripes") for (const s of [-0.13, 0.13]) box(0xf8fafc, s * w, max.y + 0.012, c.z - size.z * 0.02, w * 0.14, 0.025, size.z * 0.48);
  if (look.decal === "dc_checker")
    for (const side of [-1, 1])
      for (let i = 0; i < 10; i++) box(i % 2 ? 0x111111 : 0xffffff, side * (w / 2 + 0.01), min.y + size.y * 0.42 + (i % 2) * 0.14, c.z - size.z * 0.3 + i * size.z * 0.065, 0.03, 0.14, size.z * 0.065);
  if (look.decal === "dc_flames")
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) box(i % 2 ? 0xfacc15 : 0xf97316, side * (w / 2 + 0.02), min.y + size.y * 0.28 + i * 0.13, max.z - size.z * (0.18 + (i % 2) * 0.09 + 0.05), 0.04, 0.13, size.z * (0.3 - (i % 2) * 0.12));
  if (look.decal === "dc_web")
    for (let i = 0; i < 4; i++) box(0x111111, 0, max.y + 0.015, c.z, 0.05, 0.02, size.z * 0.42).rotation.y = (i * Math.PI) / 4;

  const rims: Record<string, number> = { rm_white: 0xf8fafc, rm_red: 0xef4444, rm_gold: 0xfbbf24 };
  if (look.rims && rims[look.rims] !== undefined)
    for (const side of [-1, 1])
      for (const z of [min.z + size.z * 0.2, max.z - size.z * 0.2]) add(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 10).rotateZ(Math.PI / 2), lam(rims[look.rims]), side * (w / 2 + 0.03), min.y + 0.36, z);

  if (look.plate) {
    const mat = new THREE.MeshBasicMaterial({ map: plateTexture(look.plate) });
    add(new THREE.PlaneGeometry(1.25, 0.32), mat, 0, min.y + size.y * 0.32, min.z - 0.03).rotation.y = Math.PI;
    add(new THREE.PlaneGeometry(1.25, 0.32), mat, 0, min.y + size.y * 0.3, max.z + 0.03);
  }
  car.body.add(extra);
}
