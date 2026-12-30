// Атмосфера заданий: свой свет, частицы, декорации вдоль дороги и уникальные события.
import * as THREE from "three";
import type { Game } from "./engine";
import type { Mood } from "./environment";
import { makeItem, waveItem, type ItemKind } from "./items";
import { EDGES, height, pointOn } from "./map";

type Fall = "bats" | "confetti" | "embers" | "flash" | "papers" | "bubbles" | "petals" | "ash" | "sparks" | "money";
type PropKind = "candles" | "crop" | "ferns" | "cones" | "boxes" | "web" | "gotham" | "manhole" | "barrels" | "flags" | "crates" | "fish" | "hay" | "news";
type Flyer = "pterodactyl" | "helicopter" | "blimp" | "ufo" | "bat" | "plane" | "ghost" | "glider" | "comet" | "cape" | "lantern";

type EventDef =
  | { kind: "bonus"; text: string; item: ItemKind; money: number; time?: number }
  | { kind: "hazard"; text: string; color: number; slow: number }
  | { kind: "flyby"; text: string; what: Flyer; sound?: string }
  | { kind: "burst"; text: string; sound?: string };

interface Theme {
  mood?: Mood;
  fall: Fall;
  colors: number[];
  props: PropKind;
  events: EventDef[];
}

const mood = (sky: number, sun: number, sunI: number, amb: number, ambI: number, fog = 0.2, rain = false, storm = false): Mood => ({ sky, sun, sunI, amb, ambI, fog, rain, storm });
const NOIR = mood(0x1b2233, 0x8aa0c8, 0.7, 0x6d7a99, 1.35, 0.55);

const THEMES: Record<string, Theme> = {
  ghosts: {
    fall: "embers", colors: [0x8affc1, 0x9ad8ff, 0xd3a6ff], props: "candles",
    events: [
      { kind: "bonus", text: "Бродячая ловушка! Подберите", item: "trap", money: 250, time: 8 },
      { kind: "hazard", text: "Эктоплазма на дороге!", color: 0x4ade80, slow: 0.45 },
      { kind: "flyby", text: "Призрак-трамвай пронёсся над крышами", what: "ghost", sound: "roar" },
    ],
  },
  aliens: {
    fall: "sparks", colors: [0x4ade80, 0x67e8f9], props: "crop",
    events: [
      { kind: "flyby", text: "Разведчик пришельцев сканирует квартал", what: "ufo", sound: "zap" },
      { kind: "bonus", text: "Сбитый зонд — трофей для агентства", item: "probe", money: 300, time: 6 },
      { kind: "hazard", text: "Гравитационная аномалия!", color: 0xa855f7, slow: 0.4 },
    ],
  },
  dino: {
    fall: "ash", colors: [0x78716c, 0xf97316], props: "ferns",
    events: [
      { kind: "flyby", text: "Птеродактиль пикирует на такси!", what: "pterodactyl", sound: "roar" },
      { kind: "burst", text: "Извержение! Камни сыплются с неба", sound: "boom" },
      { kind: "bonus", text: "Яйцо с выставки — спасите его", item: "bone", money: 280, time: 7 },
    ],
  },
  hero: {
    mood: mood(0xc9704a, 0xffa56b, 1.7, 0xc0a0a0, 1.5, 0.25), fall: "papers", colors: [0xf8fafc, 0xfde047], props: "cones",
    events: [
      { kind: "flyby", text: "Вертолёт новостей ведёт прямой эфир", what: "helicopter", sound: "siren" },
      { kind: "bonus", text: "Огнетушитель на обочине", item: "extinguisher", money: 200, time: 6 },
      { kind: "burst", text: "Зеваки снимают вас на телефоны!", sound: "pop" },
    ],
  },
  turtles: {
    mood: mood(0x233b2b, 0xa3e635, 1, 0x7fae72, 1.45, 0.2), fall: "bubbles", colors: [0x86efac, 0xbbf7d0], props: "manhole",
    events: [
      { kind: "bonus", text: "Курьер Фут-клана обронил коробку!", item: "pizza", money: 220, time: 6 },
      { kind: "hazard", text: "Пролитая мутагенная слизь!", color: 0x84cc16, slow: 0.45 },
      { kind: "burst", text: "Ниндзя в засаде: дымовые шашки!", sound: "pop" },
    ],
  },
  spider: {
    mood: mood(0x7c3f6b, 0xff9e7a, 1.5, 0xb08ab8, 1.5, 0.2), fall: "petals", colors: [0xffffff, 0xe2e8f0], props: "web",
    events: [
      { kind: "flyby", text: "Гоблин на глайдере прямо над вами!", what: "glider", sound: "roar" },
      { kind: "bonus", text: "Картридж паутины на капоте", item: "cartridge", money: 220, time: 7 },
      { kind: "hazard", text: "Паутина поперёк улицы", color: 0xe2e8f0, slow: 0.55 },
    ],
  },
  batman: {
    mood: mood(0x0d1228, 0x93a4ff, 0.55, 0x5b68a8, 1.3, 0.35, true, true), fall: "bats", colors: [0x111111, 0x1e1b4b], props: "gotham",
    events: [
      { kind: "flyby", text: "Бэт-сигнал и крылатая тень над городом", what: "bat", sound: "thunder" },
      { kind: "hazard", text: "Банановая бомба Джокера!", color: 0xa3e635, slow: 0.45 },
      { kind: "bonus", text: "Бэтаранг застрял в столбе", item: "batarang", money: 260, time: 6 },
    ],
  },
  super: {
    mood: mood(0x4a9ee8, 0xfff3c4, 2.6, 0xd6e8ff, 1.8, 0), fall: "petals", colors: [0x4ade80, 0xbbf7d0], props: "news",
    events: [
      { kind: "flyby", text: "Это птица? Это самолёт? Это чужой плащ!", what: "cape" },
      { kind: "hazard", text: "Зелёный камень на асфальте — объезжайте!", color: 0x22c55e, slow: 0.5 },
      { kind: "bonus", text: "Свинцовая пластина пригодится", item: "plate", money: 240 },
    ],
  },
  ghost: {
    mood: mood(0x1c1535, 0x9b8ae0, 0.65, 0x6f63a8, 1.35, 0.45, true, true), fall: "embers", colors: [0x8affc1, 0xd3a6ff], props: "candles",
    events: [
      { kind: "flyby", text: "Аномалия ушла в небо", what: "ghost", sound: "roar" },
      { kind: "hazard", text: "Лужа слизи!", color: 0x4ade80, slow: 0.45 },
      { kind: "bonus", text: "Банка образцов", item: "jar", money: 200, time: 6 },
    ],
  },
  mafia: {
    mood: mood(0x8a6a45, 0xffd9a0, 1.5, 0xc7a579, 1.4, 0.3), fall: "money", colors: [0x86efac, 0x4ade80], props: "barrels",
    events: [
      { kind: "burst", text: "Семья Марчелло открыла огонь в воздух!", sound: "boom" },
      { kind: "hazard", text: "Люди Марчелло рассыпали гвозди", color: 0x64748b, slow: 0.45 },
      { kind: "bonus", text: "Саквояж дона на дороге", item: "suitcase", money: 450 },
    ],
  },
  taxi: {
    mood: mood(0x6cc4f5, 0xfff1b8, 2.7, 0xe0efff, 1.8, 0), fall: "confetti", colors: [0x2563eb, 0xf8fafc, 0xdc2626], props: "flags",
    events: [
      { kind: "flyby", text: "Самолёт министра заходит на посадку!", what: "plane", sound: "nitro" },
      { kind: "bonus", text: "Канистра нитро!", item: "rocket", money: 200, time: 6 },
      { kind: "burst", text: "Болельщики салютуют вашему такси", sound: "pop" },
    ],
  },
  case_bag: {
    mood: NOIR, fall: "papers", colors: [0xcbd5e1, 0x94a3b8], props: "crates",
    events: [
      { kind: "flyby", text: "Дирижабль с прожектором ищет чемодан", what: "blimp" },
      { kind: "bonus", text: "Обрывок улики!", item: "receipt", money: 260 },
      { kind: "burst", text: "Папарацци заметили инспектора", sound: "pop" },
    ],
  },
  case_cat: {
    mood: mood(0x6a5a86, 0xffc7b0, 1.3, 0xb8a6c8, 1.5, 0.35), fall: "petals", colors: [0xfb923c, 0xfdba74], props: "fish",
    events: [
      { kind: "bonus", text: "Следы Бюджета на тротуаре!", item: "paw", money: 250 },
      { kind: "flyby", text: "Кто-то запустил фонарик «Найдите кота»", what: "lantern" },
      { kind: "hazard", text: "Разлитое молоко — кот где-то рядом", color: 0xf8fafc, slow: 0.55 },
    ],
  },
  case_van: {
    mood: mood(0x101a2b, 0x7f9ad0, 0.55, 0x546390, 1.25, 0.6), fall: "embers", colors: [0xfef08a, 0xfde047], props: "hay",
    events: [
      { kind: "bonus", text: "Из фургона выпала лампочка!", item: "bulb", money: 270 },
      { kind: "hazard", text: "Солома из кузова засыпала дорогу", color: 0xeab308, slow: 0.55 },
      { kind: "flyby", text: "Воры пустили ложную комету", what: "comet" },
    ],
  },
};

const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
const basic = (c: number, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o === 1, side: THREE.DoubleSide });
const unit = new THREE.BoxGeometry(1, 1, 1);
function box(g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, rz = 0) {
  const q = new THREE.Mesh(unit, m);
  q.position.set(x, y, z);
  q.scale.set(sx, sy, sz);
  q.rotation.set(0, ry, rz);
  g.add(q);
  return q;
}

/** декорации у обочины */
const PROPS: Record<PropKind, (g: THREE.Group, rnd: () => number) => void> = {
  candles(g, rnd) {
    box(g, lam(0x6b7280), 0, 0.9, 0, 1.2, 1.8, 0.35);
    box(g, lam(0x6b7280), 0, 1.85, 0, 0.8, 0.35, 0.35);
    for (let i = 0; i < 3; i++) {
      const x = -0.8 + i * 0.8;
      box(g, lam(0xf5f0e0), x, 0.3 + rnd() * 0.1, 0.7, 0.18, 0.6, 0.18);
      box(g, basic(0xffc857), x, 0.82, 0.7, 0.14, 0.28, 0.14);
    }
  },
  crop(g) {
    for (let i = 0; i < 12; i++) box(g, basic(0x4ade80, 0.7), Math.cos(i * 0.52) * 2.2, 0.06, Math.sin(i * 0.52) * 2.2, 0.9, 0.06, 0.3, -i * 0.52 + 1.57);
    box(g, basic(0x67e8f9, 0.25), 0, 3, 0, 0.5, 6, 0.5);
  },
  ferns(g, rnd) {
    for (let i = 0; i < 9; i++) box(g, lam(i % 2 ? 0x2f7d32 : 0x4caf50), Math.cos(i * 0.7) * 0.8, 1 + rnd() * 0.5, Math.sin(i * 0.7) * 0.8, 1.9, 0.14, 0.45, -i * 0.7, 0.55);
    box(g, lam(0x6d4c2f), 0, 0.6, 0, 0.5, 1.2, 0.5);
  },
  cones(g) {
    for (const x of [-1.2, 0, 1.2]) {
      box(g, lam(0xf97316), x, 0.55, 0, 0.35, 1, 0.35);
      box(g, lam(0xf8fafc), x, 0.65, 0, 0.37, 0.2, 0.37);
      box(g, lam(0x1f2937), x, 0.08, 0, 0.8, 0.14, 0.8);
    }
    box(g, lam(0xfacc15), 0, 0.95, 0, 2.8, 0.14, 0.06);
  },
  boxes(g, rnd) {
    for (let i = 0; i < 4; i++) box(g, lam(0xc58b4e), (i % 2) * 1.1 - 0.5, 0.45 + Math.floor(i / 2) * 0.9, rnd() * 0.3, 0.9, 0.9, 0.9, rnd());
  },
  crates(g, rnd) {
    PROPS.boxes(g, rnd);
    box(g, lam(0x374151), 1.8, 1.6, 0, 0.16, 3.2, 0.16);
    box(g, basic(0xfef3c7, 0.18), 1.8, 1.6, 0, 1.6, 3, 1.6);
    box(g, basic(0xfef9c3), 1.8, 3.25, 0, 0.5, 0.3, 0.5);
  },
  web(g) {
    for (const x of [-2, 2]) box(g, lam(0x475569), x, 2.2, 0, 0.18, 4.4, 0.18);
    for (let i = 0; i < 6; i++) box(g, basic(0xffffff, 0.7), 0, 2.6, 0, 4.4, 0.04, 0.04, 0, (i * Math.PI) / 6);
    for (const r of [0.8, 1.5]) for (let i = 0; i < 8; i++) box(g, basic(0xffffff, 0.6), Math.cos(i * 0.785) * r, 2.6 + Math.sin(i * 0.785) * r, 0, r * 0.78, 0.04, 0.04, 0, i * 0.785 + 1.57);
  },
  gotham(g) {
    box(g, lam(0x111827), 0, 2.4, 0, 0.25, 4.8, 0.25);
    box(g, basic(0xfde68a), 0, 4.9, 0, 0.7, 0.7, 0.7);
    box(g, basic(0xfde68a, 0.1), 0, 2.4, 0, 2.6, 4.8, 2.6);
    box(g, lam(0x1f2937), 1.2, 1.2, 0, 1.1, 1.4, 0.8);
    box(g, lam(0x312e81), 1.2, 2.3, 0, 0.6, 0.8, 0.5);
    for (const s of [-0.2, 0.2]) box(g, lam(0x1f2937), 1.2 + s, 2.95, 0, 0.14, 0.5, 0.14);
  },
  manhole(g) {
    box(g, lam(0x374151), 0, 0.07, 0, 1.8, 0.1, 1.8, 0.78);
    box(g, lam(0x4b5563), 0, 0.14, 0, 1.3, 0.08, 1.3);
    for (let i = 0; i < 5; i++) box(g, basic(0xbef264, 0.35), Math.sin(i * 2) * 0.4, 0.6 + i * 0.55, Math.cos(i * 3) * 0.4, 0.5 + i * 0.12, 0.4, 0.5 + i * 0.12, i);
  },
  barrels(g) {
    for (const [x, y, z] of [[-0.7, 0.65, 0], [0.7, 0.65, 0.2], [0, 1.95, 0.1]]) {
      box(g, lam(0x7c4a2d), x, y, z, 1.1, 1.3, 1.1, 0.4);
      box(g, lam(0x1f2937), x, y + 0.3, z, 1.14, 0.12, 1.14, 0.4);
    }
  },
  flags(g) {
    for (const x of [-2, 2]) box(g, lam(0xcbd5e1), x, 2, 0, 0.14, 4, 0.14);
    for (let i = 0; i < 9; i++) box(g, basic([0x2563eb, 0xf8fafc, 0xdc2626][i % 3]), -1.8 + i * 0.45, 3.6 - Math.sin((i / 8) * Math.PI) * 0.5, 0, 0.35, 0.5, 0.04);
  },
  fish(g) {
    box(g, lam(0x60a5fa), 0, 0.5, 0, 2, 1, 1.1);
    for (let i = 0; i < 4; i++) box(g, lam(0xcbd5e1), -0.7 + i * 0.47, 1.1, 0, 0.35, 0.16, 0.8, 0.3);
    box(g, lam(0xfb923c), 1.7, 0.45, 0, 0.7, 0.7, 0.5);
    box(g, lam(0xfb923c), 1.7, 1, 0.1, 0.5, 0.45, 0.4);
  },
  hay(g, rnd) {
    for (let i = 0; i < 3; i++) box(g, lam(0xeab308), i * 1.1 - 1.1, 0.5 + (i === 1 ? 0.9 : 0), 0, 1.2, 0.9, 1.2, rnd() * 0.5);
  },
  news(g) {
    box(g, lam(0x1d4ed8), 0, 0.9, 0, 1, 1.8, 0.7);
    box(g, lam(0xf8fafc), 0, 1.35, 0.37, 0.8, 0.7, 0.05);
    for (let i = 0; i < 3; i++) box(g, lam(0x111827), 0, 1.5 - i * 0.18, 0.41, 0.65, 0.07, 0.02);
  },
};

function flyer(what: Flyer) {
  const g = new THREE.Group();
  const wing = (m: THREE.Material, span: number, depth: number) => {
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.name = s < 0 ? "wingL" : "wingR";
      box(w, m, (s * span) / 2, 0, 0, span, 0.12, depth);
      g.add(w);
    }
  };
  if (what === "pterodactyl") {
    box(g, lam(0x8a6d4b), 0, 0, 0, 0.8, 0.8, 2.6);
    box(g, lam(0xd97706), 0, 0.3, 2.1, 0.3, 0.3, 1.8);
    wing(lam(0x92633a), 4, 1.3);
  } else if (what === "bat") {
    wing(basic(0x0b0b10), 4.5, 1.8);
    box(g, basic(0x0b0b10), 0, 0, 0, 1.2, 0.8, 1.4);
    for (const s of [-0.4, 0.4]) box(g, basic(0x0b0b10), s, 0.6, 0.6, 0.25, 0.7, 0.25);
    box(g, basic(0xfde68a, 0.12), 0, -8, 0, 4, 16, 4);
  } else if (what === "helicopter" || what === "plane") {
    box(g, lam(what === "plane" ? 0xf8fafc : 0xdc2626), 0, 0, 0, 1.8, 1.6, what === "plane" ? 9 : 4);
    if (what === "plane") {
      box(g, lam(0x2563eb), 0, 0, 0.3, 11, 0.2, 1.8);
      box(g, lam(0xdc2626), 0, 1.4, -3.8, 0.2, 2, 1.4);
    } else {
      box(g, lam(0xdc2626), 0, 0.2, -3.4, 0.5, 0.5, 3.4);
      const rotor = box(g, lam(0x111827), 0, 1.2, 0, 8, 0.1, 0.4);
      rotor.name = "rotor";
    }
  } else if (what === "blimp") {
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.4, 18, 12), lam(0x64748b));
    body.scale.z = 2.3;
    g.add(body);
    box(g, lam(0x1f2937), 0, -2.8, 0, 1.2, 0.8, 2.4);
    box(g, basic(0xfef9c3, 0.14), 0, -10, 0, 3, 14, 3);
  } else if (what === "ufo") {
    const disc = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 10), lam(0x9ca3af));
    disc.scale.y = 0.28;
    g.add(disc);
    box(g, basic(0x67e8f9), 0, 0.9, 0, 1.8, 0.9, 1.8);
    box(g, basic(0x86efac, 0.2), 0, -8, 0, 3, 16, 3);
  } else if (what === "ghost") {
    for (let i = 0; i < 6; i++) box(g, basic(0x8affc1, 0.55 - i * 0.07), 0, Math.sin(i) * 0.4, -i * 1.8, 3 - i * 0.3, 2.4 - i * 0.2, 1.6);
    for (const s of [-0.6, 0.6]) box(g, basic(0x07130d), s, 0.4, 0.85, 0.45, 0.6, 0.1);
  } else if (what === "glider") {
    wing(lam(0x15803d), 2.8, 1);
    box(g, lam(0x6d28d9), 0, 0.9, 0, 0.8, 1.4, 0.6);
    box(g, lam(0x65a30d), 0, 2, 0, 0.7, 0.7, 0.7);
    box(g, basic(0xf97316, 0.8), 0, -0.2, -1.6, 0.5, 0.5, 1.4);
  } else if (what === "cape") {
    box(g, lam(0x2563eb), 0, 0, 0, 0.9, 0.6, 2.4);
    box(g, lam(0xe8b48c), 0, 0.1, 1.7, 0.6, 0.6, 0.6);
    const cape = box(g, lam(0xdc2626), 0, 0.4, -1.4, 1.8, 0.1, 2.6);
    cape.name = "cape";
  } else if (what === "comet") {
    box(g, basic(0xfef08a), 0, 0, 0, 1.5, 1.5, 1.5, 0.78, 0.78);
    for (let i = 1; i < 8; i++) box(g, basic(0xfb923c, 0.8 - i * 0.09), 0, i * 0.3, -i * 1.3, 1.3 - i * 0.14, 1.3 - i * 0.14, 1.2);
  } else {
    box(g, basic(0xfb923c, 0.9), 0, 0, 0, 2.2, 2.8, 2.2);
    box(g, basic(0xfef08a), 0, -1.6, 0, 0.8, 0.5, 0.8);
  }
  return g;
}

interface Live {
  def: EventDef;
  g: THREE.Group;
  x: number;
  z: number;
  t: number;
  dir: number;
}

const N = 190;

export class Atmosphere {
  private game: Game;
  private key: string | null = null;
  private group = new THREE.Group();
  private parts: THREE.InstancedMesh;
  private partMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false });
  private seeds: number[][] = Array.from({ length: N }, () => [Math.random(), Math.random(), Math.random()]);
  private props: THREE.Group[] = [];
  private live: Live[] = [];
  private next = 8;
  private eventI = 0;
  private t = 0;
  private myMood: Mood | null = null;
  private slowed = 0;
  private d = new THREE.Object3D();
  private color = new THREE.Color();

  constructor(game: Game) {
    this.game = game;
    this.parts = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.partMat, N);
    this.parts.frustumCulled = false;
    this.parts.visible = false;
    game.scene.add(this.group, this.parts);
  }

  private clear() {
    this.group.clear();
    this.props = [];
    this.live = [];
    this.parts.visible = false;
    if (this.myMood && this.game.env.mood === this.myMood) this.game.env.mood = null;
    this.myMood = null;
  }

  private begin(theme: Theme) {
    this.clear();
    this.next = 7;
    this.eventI = Math.floor(Math.random() * theme.events.length);
    for (let i = 0; i < N; i++) this.parts.setColorAt(i, this.color.setHex(theme.colors[i % theme.colors.length]));
    if (this.parts.instanceColor) this.parts.instanceColor.needsUpdate = true;
    this.parts.visible = true;
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      PROPS[theme.props](g, Math.random);
      g.position.y = -50;
      this.group.add(g);
      this.props.push(g);
    }
  }

  /** случайная точка на дороге рядом с машиной */
  private roadPoint(min: number, max: number, side = 0) {
    const pl = this.game.player;
    for (let k = 0; k < 60; k++) {
      const e = EDGES[Math.floor(Math.random() * EDGES.length)];
      const p = pointOn(e, Math.random() * e.len);
      const x = p.x - p.dz * side;
      const z = p.z + p.dx * side;
      const d = Math.hypot(x - pl.x, z - pl.z);
      if (d > min && d < max) return { x, z, h: Math.atan2(p.dx, p.dz) };
    }
    return null;
  }

  private fire(def: EventDef) {
    const g = this.game;
    const pl = g.player;
    const node = new THREE.Group();
    let at = { x: pl.x, z: pl.z };
    if (def.kind === "bonus" || def.kind === "hazard") {
      // бонусы и помехи появляются по ходу движения
      const fx = Math.sin(pl.h);
      const fz = Math.cos(pl.h);
      let found = this.roadPoint(20, 55);
      for (let k = 0; k < 12 && found && (found.x - pl.x) * fx + (found.z - pl.z) * fz < 8; k++) found = this.roadPoint(20, 55);
      if (!found) return;
      at = found;
      if (def.kind === "bonus") node.add(makeItem(def.item, 1.4));
      else {
        for (let i = 0; i < 9; i++) box(node, basic(def.color, 0.75), Math.sin(i * 2.4) * 1.8, 0.1 + (i % 3) * 0.02, Math.cos(i * 1.7) * 1.8, 1.4, 0.08, 1.1, i);
        for (let i = 0; i < 4; i++) box(node, basic(def.color, 0.5), Math.sin(i * 4) * 1.2, 0.5, Math.cos(i * 4) * 1.2, 0.4, 0.8, 0.4, i);
      }
      node.position.set(at.x, height(at.x, at.z), at.z);
    } else if (def.kind === "flyby") node.add(flyer(def.what));
    if (def.kind === "burst") {
      for (let i = 0; i < 6; i++) g.stunts.burst(pl.x + (Math.random() - 0.5) * 24, height(pl.x, pl.z) + 6 + Math.random() * 8, pl.z + (Math.random() - 0.5) * 24, 45);
    } else {
      this.group.add(node);
      this.live.push({ def, g: node, x: at.x, z: at.z, t: 0, dir: Math.random() * 6.28 });
    }
    if ("sound" in def && def.sound) g.audio.play(def.sound as Parameters<typeof g.audio.play>[0]);
    g.toast(def.text, def.kind === "hazard" ? "bad" : "info");
  }

  update(dt: number) {
    const g = this.game;
    const id = g.special?.def.id ?? g.mission?.def.id ?? null;
    const theme = id ? THEMES[id] : undefined;
    if (id !== this.key) {
      this.key = id;
      if (theme) this.begin(theme);
      else this.clear();
    }
    if (!theme || !dt) return;
    this.t += dt;
    if (theme.mood && !g.env.mood) g.env.mood = this.myMood = theme.mood;
    const pl = g.player;
    const base = height(pl.x, pl.z);

    // частицы вокруг машины
    const up = theme.fall === "embers" || theme.fall === "bubbles" || theme.fall === "sparks";
    const size = { bats: 0.9, confetti: 0.3, embers: 0.2, flash: 0.5, papers: 0.6, bubbles: 0.35, petals: 0.35, ash: 0.18, sparks: 0.22, money: 0.55 }[theme.fall];
    for (let i = 0; i < N; i++) {
      const [a, b, c] = this.seeds[i];
      const speed = theme.fall === "bats" ? 0.02 : 0.08 + c * 0.08;
      const v = (b + this.t * speed) % 1;
      const wrap = (u: number, off: number) => ((((u * 90 - off) % 90) + 90) % 90) - 45;
      const x = pl.x + wrap(a, pl.x) + Math.sin(this.t + i) * (theme.fall === "bats" ? 6 : 1);
      const z = pl.z + wrap(c, pl.z) + Math.cos(this.t * 0.8 + i) * (theme.fall === "bats" ? 6 : 1);
      const y = theme.fall === "bats" ? 8 + b * 10 + Math.sin(this.t * 2 + i) * 2 : up ? v * 14 : 16 - v * 16;
      this.d.position.set(x, base + y, z);
      this.d.rotation.set(this.t * (theme.fall === "embers" ? 0.5 : 2) + i, i + this.t, theme.fall === "bats" ? Math.sin(this.t * 14 + i) * 0.7 : i);
      const on = theme.fall !== "bats" || i < 40;
      this.d.scale.set(on ? size : 0, on ? size * (theme.fall === "money" || theme.fall === "bats" ? 0.45 : 1) : 0, 1);
      this.d.updateMatrix();
      this.parts.setMatrixAt(i, this.d.matrix);
    }
    this.parts.instanceMatrix.needsUpdate = true;

    for (const p of this.props) {
      if (p.position.y > -10 && Math.hypot(p.position.x - pl.x, p.position.z - pl.z) < 75) continue;
      const s = this.roadPoint(p.position.y < -10 ? 14 : 45, 70, (Math.random() < 0.5 ? -1 : 1) * 7);
      if (!s || g.city.world.overlaps(s.x - 1, s.x + 1, s.z - 1, s.z + 1)) continue;
      p.position.set(s.x, height(s.x, s.z) + 0.14, s.z);
      p.rotation.y = s.h + Math.PI / 2;
    }

    if ((this.next -= dt) <= 0 && !g.venues.cine) {
      this.next = 15 + Math.random() * 10;
      this.fire(theme.events[this.eventI++ % theme.events.length]);
    }
    this.slowed = Math.max(0, this.slowed - dt);
    for (const e of [...this.live]) {
      e.t += dt;
      let dead = false;
      if (e.def.kind === "bonus") {
        waveItem(e.g, this.t, 0, 2);
        if (Math.hypot(pl.x - e.x, pl.z - e.z) < 4) {
          g.save.money += e.def.money;
          if (e.def.time) g.addQuestTime(e.def.time);
          g.audio.play("cash");
          g.toast(`+${e.def.money} ₽${e.def.time ? ` · +${e.def.time} с` : ""}`, "good");
          g.stunts.burst(e.x, height(e.x, e.z) + 2, e.z, 60);
          dead = true;
        }
        dead ||= e.t > 25;
      } else if (e.def.kind === "hazard") {
        if (!this.slowed && !g.special?.hover && Math.hypot(pl.x - e.x, pl.z - e.z) < 3.2) {
          pl.speed *= e.def.slow;
          pl.vx *= e.def.slow;
          pl.vz *= e.def.slow;
          this.slowed = 2.5;
          g.audio.play("crash");
        }
        dead = e.t > 22;
      } else if (e.def.kind === "flyby") {
        const u = e.t / 7;
        const far = (u - 0.5) * 110;
        const y = e.def.what === "comet" ? 34 - u * 26 : e.def.what === "lantern" ? 4 + u * 22 : e.def.what === "pterodactyl" ? 6 + Math.pow(u - 0.5, 2) * 60 : 13 + Math.sin(e.t * 1.5) * 1.5;
        const drift = e.def.what === "lantern" ? far * 0.15 : far;
        e.g.position.set(pl.x + Math.sin(e.dir) * drift, base + y, pl.z + Math.cos(e.dir) * drift);
        e.g.rotation.y = e.dir;
        e.g.traverse((o) => {
          if (o.name === "wingL") o.rotation.z = Math.sin(e.t * 9) * 0.5;
          if (o.name === "wingR") o.rotation.z = -Math.sin(e.t * 9) * 0.5;
          if (o.name === "rotor") o.rotation.y = e.t * 25;
          if (o.name === "cape") o.rotation.x = Math.sin(e.t * 14) * 0.15;
        });
        dead = u > 1;
      }
      if (dead) {
        this.group.remove(e.g);
        this.live.splice(this.live.indexOf(e), 1);
      }
    }
  }
}
