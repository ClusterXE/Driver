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
  { id: "sp_sport", slot: "spoiler", name: "Спорт-антикрыло", icon: "", price: 2500, perk: { grip: 0.6 } },
  { id: "sp_duck", slot: "spoiler", name: "«Утиный хвост»", icon: "", price: 1400, perk: { speed: 0.5 } },
  { id: "sp_dino", slot: "spoiler", name: "Хребет ти-рекса", icon: "", price: 0, reward: "dino", perk: { accel: 1.2 } },
  { id: "sp_bat", slot: "spoiler", name: "Крылья летучей мыши", icon: "", price: 0, reward: "batman", perk: { grip: 1, speed: 0.5 } },
  { id: "sp_cape", slot: "spoiler", name: "Супер-плащ", icon: "", price: 0, reward: "super", perk: { comfort: 0.15 } },
  { id: "sp_marseille", slot: "spoiler", name: "Марсельское крыло", icon: "", price: 0, reward: "taxi", perk: { speed: 1.5 } },

  { id: "rf_rack", slot: "roof", name: "Багажник с чемоданами", icon: "", price: 900, perk: { mult: 0.03 } },
  { id: "rf_surf", slot: "roof", name: "Доска для сёрфа", icon: "", price: 1800, perk: { mult: 0.04 } },
  { id: "rf_duck", slot: "roof", name: "Резиновая утка", icon: "", price: 3000, perk: { mult: 0.05 } },
  { id: "rf_ghost", slot: "roof", name: "Протонный ранец", icon: "", price: 0, reward: "ghosts", perk: { mult: 0.08 } },
  { id: "rf_siren", slot: "roof", name: "Геройская мигалка", icon: "", price: 0, reward: "hero", perk: { mult: 0.1 } },
  { id: "rf_pizza", slot: "roof", name: "Гигантская пицца", icon: "", price: 0, reward: "turtles", perk: { mult: 0.06 } },
  { id: "rf_cat", slot: "roof", name: "Кошачьи ушки", icon: "", price: 0, reward: "case_cat", perk: { mult: 0.05 } },
  { id: "rf_bag", slot: "roof", name: "Чемодан учёного", icon: "", price: 0, reward: "case_bag", perk: { accel: 0.6 } },
  { id: "rf_lamp", slot: "roof", name: "Возвращённый фонарь", icon: "", price: 0, reward: "case_van", perk: { comfort: 0.1 } },

  { id: "ne_cyan", slot: "neon", name: "Бирюзовый неон", icon: "", price: 1500, perk: { mult: 0.02 } },
  { id: "ne_pink", slot: "neon", name: "Розовый неон", icon: "", price: 1500, perk: { mult: 0.02 } },
  { id: "ne_orange", slot: "neon", name: "Янтарный неон", icon: "", price: 1500, perk: { mult: 0.02 } },
  { id: "ne_ufo", slot: "neon", name: "Антиграв пришельцев", icon: "", price: 0, reward: "aliens", perk: { accel: 1, comfort: 0.1 } },

  { id: "rm_white", slot: "rims", name: "Белые диски", icon: "", price: 700 },
  { id: "rm_red", slot: "rims", name: "Красные диски", icon: "", price: 900 },
  { id: "rm_gold", slot: "rims", name: "Золотые диски", icon: "", price: 4000, perk: { mult: 0.03 } },

  { id: "dc_stripes", slot: "decal", name: "Гоночные полосы", icon: "", price: 800 },
  { id: "dc_checker", slot: "decal", name: "Шашечки", icon: "", price: 1000, perk: { mult: 0.02 } },
  { id: "dc_flames", slot: "decal", name: "Языки пламени", icon: "", price: 2200, perk: { accel: 0.4 } },
  { id: "dc_web", slot: "decal", name: "Паутина", icon: "", price: 0, reward: "spider", perk: { grip: 1.2 } },

  { id: "hr_melody", slot: "horn", name: "Весёлая мелодия", icon: "", price: 1000 },
  { id: "hr_roar", slot: "horn", name: "Рёв динозавра", icon: "", price: 0, reward: "dino" },
  { id: "hr_wail", slot: "horn", name: "Вой ловца", icon: "", price: 0, reward: "ghost" },
];

/** что получает водитель за задание */
export const rewardsFor = (mission: string) => [
  ...PAINTS.filter((p) => p.reward === mission).map((p) => `краска «${p.name}»`),
  ...PARTS.filter((p) => p.reward === mission).map((p) => `${p.name}`),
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

  // Детали садятся на настоящую поверхность кузова: ищем её лучами, а не по габаритной коробке.
  const ray = new THREE.Raycaster();
  const shell = [...car.body.children];
  const cast = (from: THREE.Vector3, dir: THREE.Vector3) => {
    ray.set(car.body.localToWorld(from), dir.clone().transformDirection(car.body.matrixWorld));
    const hit = ray.intersectObjects(shell, true)[0];
    return hit ? car.body.worldToLocal(hit.point.clone()) : null;
  };
  const surfaceY = (x: number, z: number) => cast(new THREE.Vector3(x, max.y + 2, z), new THREE.Vector3(0, -1, 0))?.y ?? null;
  const sideX = (y: number, z: number) => cast(new THREE.Vector3(max.x + 2, y, z), new THREE.Vector3(-1, 0, 0))?.x ?? null;
  const endZ = (y: number, front: boolean) => cast(new THREE.Vector3(c.x, y, front ? max.z + 2 : min.z - 2), new THREE.Vector3(0, 0, front ? -1 : 1))?.z ?? (front ? max.z : min.z);
  const w = size.x;

  // крыша: участок кабины на максимальной высоте (по бокам от центра, чтобы не принять «шашечки» за крышу)
  const profile = Array.from({ length: 48 }, (_, i) => {
    const z = min.z + ((i + 0.5) / 48) * size.z;
    const l = surfaceY(c.x - w * 0.27, z) ?? min.y;
    const r = surfaceY(c.x + w * 0.27, z) ?? min.y;
    return { z, y: Math.min(l, r) };
  });
  const roofY = Math.max(...profile.map((p) => p.y));
  const roof = profile.filter((p) => p.y > roofY - 0.2);
  const rz0 = roof[0].z;
  const rz1 = roof[roof.length - 1].z;
  const rc = (rz0 + rz1) / 2;
  const rl = Math.max(0.8, rz1 - rz0 + size.z / 48);
  const rw = Math.max(1, ((sideX(roofY - 0.12, rc) ?? c.x + w * 0.4) - c.x) * 2);
  const top = Math.max(...roof.map((p) => surfaceY(c.x, p.z) ?? roofY));

  const deckZ = min.z + Math.min(0.35, size.z * 0.09);
  const deck = surfaceY(c.x + w * 0.22, deckZ) ?? min.y + size.y * 0.55;
  const hatch = deck > roofY - 0.26;
  const spoilerZ = hatch ? rz0 + 0.1 : deckZ;
  const spoilerY = hatch ? surfaceY(c.x + w * 0.22, rz0 + 0.12) ?? roofY : deck;
  const spoilerW = Math.min(w * 0.94, Math.max(1.1, ((sideX(spoilerY - 0.15, spoilerZ) ?? c.x + w * 0.45) - c.x) * 2));
  const rise = hatch ? 0.14 : 0.42;
  switch (look.spoiler) {
    case "sp_sport":
    case "sp_marseille": {
      const color = look.spoiler === "sp_marseille" ? 0xf8fafc : 0x1f2937;
      box(color, c.x, spoilerY + rise, spoilerZ - 0.05, spoilerW * 1.02, 0.09, 0.42);
      for (const k of [-0.32, 0.32]) box(color, c.x + k * spoilerW, spoilerY + rise / 2 - 0.04, spoilerZ, 0.1, rise + 0.08, 0.18);
      if (look.spoiler === "sp_marseille") for (const k of [-0.5, 0.5]) box(0x2563eb, c.x + k * spoilerW, spoilerY + rise + 0.04, spoilerZ - 0.05, 0.08, 0.28, 0.5);
      break;
    }
    case "sp_duck":
      box(0x111827, c.x, spoilerY + 0.07, spoilerZ, spoilerW * 0.92, 0.12, 0.36).rotation.x = 0.4;
      break;
    case "sp_dino":
      // гребень повторяет линию кузова
      for (let i = 0; i < (look.roof ? 2 : 6); i++) {
        const z = deckZ + i * ((rz1 - deckZ) / 5.6);
        const h = 0.55 - Math.abs(i - 2.5) * 0.07;
        add(new THREE.ConeGeometry(0.17, h, 4), lam(0xf5f0dc), c.x, (surfaceY(c.x, z) ?? roofY) + h / 2 - 0.03, z);
      }
      break;
    case "sp_bat":
      for (const k of [-1, 1]) {
        box(0x111111, c.x + k * spoilerW * 0.4, spoilerY + 0.36, spoilerZ, 0.1, 0.8, 0.55).rotation.z = -k * 0.3;
        add(new THREE.ConeGeometry(0.12, 0.45, 4), lam(0x111111), c.x + k * spoilerW * 0.54, spoilerY + 0.9, spoilerZ).rotation.z = -k * 0.3;
      }
      break;
    case "sp_cape": {
      const back = endZ(min.y + size.y * 0.45, false);
      box(0xdc2626, c.x, spoilerY - 0.08, back - 0.42, spoilerW * 0.85, 0.06, 1).rotation.x = -0.45;
      box(0xfacc15, c.x, spoilerY - 0.02, back - 0.36, spoilerW * 0.3, 0.06, 0.42).rotation.x = -0.45;
      break;
    }
  }

  if (look.roof) {
    // если на крыше уже есть знак, ставим багажник над ним
    const sign = top > roofY + 0.18;
    const ry = sign ? top + 0.05 : roofY + 0.01;
    const k = Math.max(0.55, Math.min(1, rw / 1.9, rl / 1.5));
    const deckGroup = new THREE.Group();
    deckGroup.position.set(c.x, ry, rc);
    deckGroup.scale.setScalar(k);
    extra.add(deckGroup);
    const len = Math.min(rl / k, 2.6);
    const wide = rw / k;
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      deckGroup.add(m);
      return m;
    };
    const slab = (color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, mat?: THREE.Material) => put(new THREE.BoxGeometry(sx, sy, sz), mat ?? lam(color), x, y, z);
    if (sign) box(0x1f2937, c.x, ry - 0.03, rc, rw * 0.9, 0.05, rl * 0.86);
    if (sign)
      for (const z of [-rl * 0.38, rl * 0.38]) {
        const foot = surfaceY(c.x + rw * 0.4, rc + z) ?? roofY;
        for (const side of [-0.4, 0.4]) box(0x1f2937, c.x + side * rw, (foot + ry) / 2, rc + z, 0.07, ry - foot + 0.04, 0.07);
      }
    switch (look.roof) {
      case "rf_rack":
        for (const x of [-0.36, 0.36]) slab(0x334155, x * wide, 0.05, 0, 0.08, 0.1, len * 0.92);
        for (const z of [-0.4, 0, 0.4]) slab(0x334155, 0, 0.1, z * len, wide * 0.78, 0.05, 0.08);
        slab(0x92400e, -wide * 0.14, 0.32, -len * 0.16, wide * 0.38, 0.38, len * 0.38);
        slab(0x1d4ed8, wide * 0.18, 0.27, len * 0.2, wide * 0.3, 0.28, len * 0.32);
        break;
      case "rf_surf":
        for (const z of [-0.28, 0.28]) slab(0x334155, 0, 0.05, z * len, wide * 0.8, 0.09, 0.09);
        slab(0x22d3ee, wide * 0.12, 0.16, 0, wide * 0.36, 0.1, len * 1.12);
        slab(0xfacc15, wide * 0.12, 0.22, 0, wide * 0.08, 0.03, len * 1.08);
        break;
      case "rf_duck":
        put(new THREE.SphereGeometry(0.5, 12, 10), lam(0xfacc15), 0, 0.4, -0.1).scale.set(1, 0.82, 1.2);
        put(new THREE.SphereGeometry(0.32, 12, 10), lam(0xfacc15), 0, 0.95, 0.26);
        slab(0xf97316, 0, 0.9, 0.62, 0.28, 0.11, 0.22);
        for (const x of [-0.15, 0.15]) slab(0x111111, x, 1.03, 0.54, 0.07, 0.07, 0.06);
        break;
      case "rf_ghost":
        slab(0x334155, 0, 0.05, 0, wide * 0.78, 0.1, 0.5);
        for (const x of [-0.38, 0.38]) {
          slab(0x334155, x, 0.38, -0.15, 0.48, 0.58, 0.46);
          slab(0x1f2937, x, 0.44, 0.38, 0.13, 0.13, 0.68);
          slab(0, x, 0.44, 0.76, 0.17, 0.17, 0.09, glow(0x4dffa0));
        }
        break;
      case "rf_siren":
        slab(0x1f2937, 0, 0.07, 0, wide * 0.72, 0.14, 0.4);
        slab(0, -wide * 0.19, 0.26, 0, wide * 0.28, 0.24, 0.34, glow(0xef4444));
        slab(0, wide * 0.19, 0.26, 0, wide * 0.28, 0.24, 0.34, glow(0x3b82f6));
        break;
      case "rf_pizza": {
        const r = Math.min(1, wide * 0.48);
        put(new THREE.CylinderGeometry(r, r, 0.16, 24), lam(0xe0a352), 0, 0.09, 0);
        put(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.18, 24), lam(0xfbd14b), 0, 0.12, 0);
        for (let i = 0; i < 6; i++) put(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 10), lam(0xc2321f), Math.cos(i) * r * 0.55, 0.24, Math.sin(i) * r * 0.55);
        break;
      }
      case "rf_cat":
        for (const x of [-1, 1]) {
          put(new THREE.ConeGeometry(0.3, 0.55, 4), lam(0x1f2937), x * wide * 0.28, 0.26, len * 0.18);
          put(new THREE.ConeGeometry(0.16, 0.34, 4), lam(0xf9a8d4), x * wide * 0.28, 0.23, len * 0.18 + 0.11);
        }
        break;
      case "rf_bag":
        slab(0x78350f, 0, 0.37, 0, 1.15, 0.72, 0.52);
        slab(0x1f2937, 0, 0.82, 0, 0.44, 0.16, 0.11);
        slab(0xfacc15, 0, 0.42, 0.28, 0.19, 0.19, 0.04);
        break;
      case "rf_lamp":
        slab(0x1f2937, 0, 0.04, -len * 0.2, 0.4, 0.08, 0.4);
        slab(0x1f2937, 0, 0.45, -len * 0.2, 0.12, 0.82, 0.12);
        put(new THREE.SphereGeometry(0.3, 12, 10), glow(0xffe08a), 0, 1.08, -len * 0.2);
        break;
    }
  }

  /** полоса, лежащая на капоте, крыше и багажнике по их форме */
  const drape = (color: number, x: number, width: number) => {
    let prev: { y: number; z: number } | null = null;
    for (let i = 0; i <= 44; i++) {
      const z = min.z + 0.3 + (i / 44) * (size.z - 0.66);
      const y = surfaceY(x, z);
      if (y === null) {
        prev = null;
        continue;
      }
      // полоса идёт по капоту, крыше и багажнику, но не по стёклам
      if (prev && Math.abs(y - prev.y) < (z - prev.z) * 0.6) {
        const dz = z - prev.z;
        box(color, x, (y + prev.y) / 2 + 0.012, (z + prev.z) / 2, width, 0.018, Math.hypot(dz, y - prev.y) + 0.01).rotation.x = -Math.atan2(y - prev.y, dz);
      }
      prev = { y, z };
    }
  };
  /** наклейка на борту: прижимается к обводу кузова кусочками */
  const flank = (color: number, side: number, y: number, z0: number, length: number, h: number) => {
    const steps = Math.max(1, Math.round(length / 0.2));
    for (let i = 0; i < steps; i++) {
      const z = z0 + (i + 0.5) * (length / steps);
      const x = sideX(y, z);
      if (x === null || x - c.x < w * 0.3) continue;
      box(color, c.x + side * (x - c.x + 0.012), y, z, 0.02, h, length / steps + 0.005);
    }
  };
  if (look.decal === "dc_stripes") for (const k of [-0.13, 0.13]) drape(0xf8fafc, c.x + k * w, w * 0.11);
  if (look.decal === "dc_checker")
    for (const side of [-1, 1])
      for (let i = 0; i < 12; i++) flank(i % 2 ? 0x111111 : 0xffffff, side, min.y + size.y * 0.4 + (i % 2) * 0.12, c.z - size.z * 0.3 + i * size.z * 0.05, size.z * 0.05, 0.12);
  if (look.decal === "dc_flames")
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) flank(i % 2 ? 0xfacc15 : 0xf97316, side, min.y + size.y * 0.27 + i * 0.085, max.z - size.z * (0.5 - (i % 2) * 0.1), size.z * (0.3 - (i % 2) * 0.1), 0.11);
  if (look.decal === "dc_web")
    for (let i = 0; i < 4; i++) box(0x111111, c.x, roofY + 0.015, rc, 0.04, 0.016, Math.min(rw, rl) * 0.92).rotation.y = (i * Math.PI) / 4;

  const rims: Record<string, number> = { rm_white: 0xf8fafc, rm_red: 0xef4444, rm_gold: 0xfbbf24 };
  if (look.rims && rims[look.rims] !== undefined) {
    const mat = lam(rims[look.rims]);
    if (car.wheels.length) {
      // диск крепится к самому колесу и крутится вместе с ним
      for (const wheel of car.wheels) {
        const hub = new THREE.Box3().setFromObject(wheel);
        const centre = wheel.worldToLocal(hub.getCenter(new THREE.Vector3()));
        const scale = wheel.getWorldScale(new THREE.Vector3()).x || 1;
        const half = (hub.max.x - hub.min.x) / 2 / scale;
        const radius = (hub.max.y - hub.min.y) / 2 / scale;
        const side = car.body.worldToLocal(hub.getCenter(new THREE.Vector3())).x >= c.x ? 1 : -1;
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, 0.04 / scale, 12).rotateZ(Math.PI / 2), mat);
        disc.position.set(centre.x + side * (half + 0.01 / scale), centre.y, centre.z);
        for (let k = 0; k < 3; k++) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05 / scale, radius * 1.1, radius * 0.09), lam(0x1f2937));
          spoke.rotation.x = (k * Math.PI) / 3;
          disc.add(spoke);
        }
        disc.add(new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.17, radius * 0.17, 0.08 / scale, 8).rotateZ(Math.PI / 2), mat));
        wheel.add(disc);
      }
    } else
      for (const side of [-1, 1])
        for (const z of [min.z + size.z * 0.2, max.z - size.z * 0.2]) {
          const y = min.y + 0.36;
          const x = sideX(y, z) ?? c.x + w / 2;
          add(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12).rotateZ(Math.PI / 2), mat, c.x + side * (x - c.x + 0.015), y, z);
        }
  }

  if (look.plate) {
    const mat = new THREE.MeshBasicMaterial({ map: plateTexture(look.plate) });
    const by = min.y + size.y * 0.32;
    add(new THREE.PlaneGeometry(1.1, 0.28), mat, c.x, by, endZ(by, false) - 0.02).rotation.y = Math.PI;
    add(new THREE.PlaneGeometry(1.1, 0.28), mat, c.x, by, endZ(by, true) + 0.02);
  }

  const neon: Record<string, number> = { ne_cyan: 0x22d3ee, ne_pink: 0xf472b6, ne_orange: 0xfb923c, ne_ufo: 0x6bff8f };
  if (look.neon && neon[look.neon] !== undefined) {
    const color = neon[look.neon];
    add(new THREE.PlaneGeometry(w * 1.55, size.z * 1.18).rotateX(-Math.PI / 2), glow(color, 0.3), 0, 0.09, c.z).castShadow = false;
    for (const s of [-0.5, 0.5]) box(0, s * w, min.y + 0.22, c.z, 0.08, 0.08, size.z * 0.72, glow(color));
    if (look.neon === "ne_ufo") add(new THREE.TorusGeometry(w * 0.85, 0.07, 6, 32).rotateX(Math.PI / 2), glow(0xc084fc), 0, 0.14, c.z);
  }

  car.body.add(extra);
}
