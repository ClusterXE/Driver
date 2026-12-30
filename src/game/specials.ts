// Безумные спецзадания: ловцы привидений, вторжение пришельцев, прыжок во времени и «герой новостей».
import * as THREE from "three";
import { person, type Person } from "./crowd";
import { signBoard } from "./decor";
import type { Game } from "./engine";
import { BOUNDS, EDGES, height, pointOn } from "./map";
import { findRoute, project, randomSpot, type Spot } from "./nav";

export type SpecialId = "ghosts" | "aliens" | "dino" | "hero";

export interface SpecialDef {
  id: SpecialId;
  icon: string;
  title: string;
  client: string;
  call: string[];
  reward: number;
  xp: number;
}

export const SPECIALS: Record<SpecialId, SpecialDef> = {
  ghosts: {
    id: "ghosts", icon: "👻", title: "Охотники за привидениями", client: "Доктор Вениаминов", reward: 7500, xp: 180,
    call: ["Алло, такси?! Город захвачен. Наша машина растворилась в стене. Буквально.", "Мы поставим вам фазовый преобразователь: поедете сквозь дома. Мы стреляем, вы рулите!"],
  },
  aliens: {
    id: "aliens", icon: "🛸", title: "Вторжение с орбиты", client: "Агент Ноль", reward: 6800, xp: 170,
    call: ["Это не учения. Над городом тарелки, а мой вертолёт уже на орбите.", "Соберите восемь энергоячеек и доставьте меня под их корабль. Не попадайте под лучи!"],
  },
  dino: {
    id: "dino", icon: "🦖", title: "Такси сквозь время", client: "Профессор Хронов", reward: 7000, xp: 170,
    call: ["Молодой человек! Мне нужна ваша машина и 88 километров в час!", "Я поставил в багажник хроногенератор. Если там будет кто-то зубастый… просто газуйте."],
  },
  hero: {
    id: "hero", icon: "📺", title: "Герой дня", client: "Диспетчер Зоя", reward: 8000, xp: 260,
    call: ["Всем машинам! Школьный автобус без тормозов летит по центру!", "Ты ближе всех. Обгони и держись рядом, пока водитель не сбросит ход. Потом пожар на соседней улице!"],
  },
};

export const STORIES: Record<SpecialId, string[]> = {
  ghosts: [
    "Вы не поверите, кого я на днях вёз. Охотников за привидениями!",
    "Мы ехали сквозь дома! Прямо через чью-то кухню, а они из окон лучами палят.",
    "А потом по городу шагал белый великан выше крыш. Мы его и уложили.",
  ],
  aliens: [
    "Знаете, был у меня клиент. Агент без имени. Просил подбросить под летающую тарелку.",
    "Я уворачивался от лучей, собирал какие-то батарейки по всему городу…",
    "И их корабль рванул прямо над площадью. Видели салют? Это был не салют.",
  ],
  dino: [
    "Один профессор уговорил меня разогнаться до восьмидесяти восьми.",
    "Вспышка — и вокруг вулканы. А в зеркале заднего вида тираннозавр!",
    "Он откусил мне антенну. Вернулись на тех же кристаллах, что собрали по дороге.",
  ],
  hero: [
    "Видели новости? Автобус без тормозов и пожар на одной улице.",
    "Так вот, за рулём такси был я. Подрезал автобус, вытащил соседа и довёз до больницы.",
    "Теперь бабушки у подъезда просят автограф.",
  ],
};

interface Ghost {
  g: THREE.Group;
  x: number;
  z: number;
  hp: number;
  phase: number;
}
interface Puff {
  m: THREE.Mesh;
  life: number;
  max: number;
  grow: number;
  rise: number;
}

const basic = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
const lam = (color: number) => new THREE.MeshLambertMaterial({ color });
const unit = new THREE.BoxGeometry(1, 1, 1);
const ball = new THREE.IcosahedronGeometry(1, 2);
function box(g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  const q = new THREE.Mesh(unit, m);
  q.position.set(x, y, z);
  q.scale.set(sx, sy, sz);
  g.add(q);
  return q;
}
function orb(g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) {
  const q = new THREE.Mesh(ball, m);
  q.position.set(x, y, z);
  q.scale.set(sx, sy, sz);
  g.add(q);
  return q;
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const inCity = (x: number, z: number) => ({ x: Math.max(BOUNDS.x0 + 14, Math.min(BOUNDS.x1 - 14, x)), z: Math.max(BOUNDS.z0 + 14, Math.min(BOUNDS.z1 - 14, z)) });

export class Special {
  def: SpecialDef;
  stage = 0;
  objective = "";
  counter = "";
  progress = 0;
  time: number | null = null;
  /** точка, куда ведёт навигатор */
  goal: Spot | null = null;
  speedMul = 1;
  /** сквозь стены и машины */
  phase = false;
  hover = 0;
  zoom = 1;
  /** камера смотрит между машиной и этой точкой (например, на великана) */
  focus: { x: number; z: number; y: number } | null = null;
  private game: Game;
  private group = new THREE.Group();
  private carFx = new THREE.Group();
  private ghosts: Ghost[] = [];
  private puffs: Puff[] = [];
  private beams: THREE.Mesh[][] = [];
  private t = 0;
  private boomT = 1;
  private goalT = 0;
  private caught = 0;
  private hp = 100;
  private shields = 3;
  private hitCd = 0;
  private monster: THREE.Group | null = null;
  private monsterPos = { x: 0, z: 0 };
  private ufos: { g: THREE.Group; x: number; z: number; p: number }[] = [];
  private pickup: THREE.Group | null = null;
  private rex: THREE.Group | null = null;
  private rexPos = { x: 0, z: 0, h: 0 };
  private trail: { x: number; z: number }[] = [];
  private bus: { g: THREE.Group; x: number; z: number; h: number; pts: { x: number; z: number }[]; i: number } | null = null;
  private people: Person[] = [];
  private fireAt: Spot | null = null;
  over = false;
  /** действие ЭМП: лучи пришельцев не работают */
  private emp = 0;
  private slow = 0;

  constructor(game: Game, id: SpecialId) {
    this.game = game;
    this.def = SPECIALS[id];
    game.scene.add(this.group);
    game.carBody.add(this.carFx);
    this.begin();
  }

  // ---------- общие эффекты ----------
  private puff(x: number, y: number, z: number, color: number, size: number, life: number, rise: number, grow: number, opacity = 0.85) {
    const m = new THREE.Mesh(ball, basic(color, opacity));
    m.position.set(x, y, z);
    m.scale.setScalar(size);
    this.group.add(m);
    this.puffs.push({ m, life, max: life, grow, rise });
  }

  private boom(x: number, z: number, big = 1) {
    const y = height(x, z) + 1.5;
    this.puff(x, y, z, 0xffd166, 1.4 * big, 0.45, 2, 9 * big, 0.95);
    this.puff(x, y, z, 0xf4511e, 1 * big, 0.7, 3, 6 * big);
    for (let i = 0; i < 4; i++) this.puff(x + rnd(-2, 2), y + i, z + rnd(-2, 2), 0x2b2b33, rnd(0.8, 1.6) * big, rnd(2, 3.5), rnd(2, 4), 0.9, 0.6);
    this.game.stunts.burst(x, y + 2, z, 40);
    this.game.audio.play("boom");
  }

  private ambient(dt: number, radius: number, every: number, booms: boolean) {
    const pl = this.game.player;
    if ((this.boomT -= dt) > 0) return;
    this.boomT = rnd(every * 0.5, every * 1.5);
    const a = rnd(0, 6.28);
    const d = rnd(14, radius);
    const x = pl.x + Math.cos(a) * d;
    const z = pl.z + Math.sin(a) * d;
    if (booms && Math.random() < 0.6) this.boom(x, z, rnd(0.7, 1.3));
    else for (let i = 0; i < 3; i++) this.puff(x + rnd(-3, 3), height(x, z) + 1, z + rnd(-3, 3), 0x3b3b46, rnd(1.2, 2.4), 3.5, 2.2, 0.8, 0.5);
  }

  private say(line: string) {
    this.game.chat.narrate(this.def.client, line, 0.3);
  }

  private setStage(n: number, objective: string, time: number | null = this.time) {
    this.stage = n;
    this.objective = objective;
    this.time = time;
    this.game.audio.play("order");
    this.game.toast(`${this.def.icon} ${objective}`, "info");
    this.game.resetRoute();
  }

  private spot(at: { x: number; z: number }): Spot {
    const pr = project(at);
    return { x: at.x, z: at.z, edge: pr.edge, s: pr.s, side: 1, name: this.def.title };
  }

  private roadSpot(min: number, max: number): Spot {
    const pl = this.game.player;
    let s = randomSpot();
    for (let i = 0; i < 80; i++) {
      const d = Math.hypot(s.x - pl.x, s.z - pl.z);
      if (d > min && d < max && s.x < BOUNDS.x1) break;
      s = randomSpot();
    }
    return this.onRoad(s);
  }

  /** точка на середине дороги — до неё можно доехать с любой стороны */
  private onRoad(s: Spot): Spot {
    const c = pointOn(EDGES[s.edge], s.s);
    return { ...s, x: c.x, z: c.z, name: this.def.title };
  }

  private dist(p: { x: number; z: number }) {
    return Math.hypot(this.game.player.x - p.x, this.game.player.z - p.z);
  }

  // ---------- старт ----------
  private begin() {
    const g = this.game;
    const id = this.def.id;
    this.say(this.def.call[1]);
    if (id === "ghosts") {
      g.env.mood = { sky: 0x17122b, sun: 0x8f7bd6, sunI: 0.55, amb: 0x6f63a8, ambI: 1.35, fog: 0.45, storm: true, rain: true };
      this.speedMul = 1.6;
      this.phase = true;
      this.hover = 0.55;
      this.zoom = 1.18;
      // охотники на крыше: комбинезоны, ранцы, бластеры
      for (const [x, z] of [[-0.55, -0.2], [0.55, -0.9]]) {
        box(this.carFx, lam(0xc8a26a), x, 2.25, z, 0.55, 0.75, 0.4);
        orb(this.carFx, lam(0xe0b08a), x, 2.85, z, 0.24);
        box(this.carFx, lam(0x334155), x, 2.3, z - 0.32, 0.45, 0.6, 0.25);
        box(this.carFx, basic(0xef4444), x + 0.12, 2.5, z - 0.46, 0.12, 0.12, 0.04);
        box(this.carFx, lam(0x1f2937), x, 2.35, z + 0.45, 0.14, 0.14, 0.75);
      }
      const aura = new THREE.Mesh(ball, basic(0x5cffb0, 0.16));
      aura.scale.set(2.1, 1.5, 3.3);
      aura.position.y = 1.2;
      this.carFx.add(aura);
      for (let i = 0; i < 3; i++) {
        const segs = Array.from({ length: 9 }, () => {
          const m = new THREE.Mesh(unit, basic(i === 1 ? 0x7dd3fc : 0xfb923c));
          m.visible = false;
          this.group.add(m);
          return m;
        });
        this.beams.push(segs);
      }
      for (let i = 0; i < 6; i++) this.spawnGhost();
      this.setStage(1, "Поймайте 10 привидений: держитесь рядом, лучи сделают остальное", 110);
    } else if (id === "aliens") {
      g.env.mood = { sky: 0x08261f, sun: 0x66ffc2, sunI: 0.75, amb: 0x5fae98, ambI: 1.4, fog: 0.2, storm: false, rain: false };
      this.speedMul = 1.35;
      for (let i = 0; i < 4; i++) this.ufos.push(this.spawnUfo(i, 3));
      this.nextPickup(0x4ade80);
      this.setStage(1, "Соберите 8 энергоячеек, не попадая под лучи", 150);
    } else if (id === "dino") {
      this.speedMul = 1.55;
      this.setStage(1, "Разгонитесь до 88 км/ч!", 60);
    } else {
      this.speedMul = 1.25;
      this.spawnBus();
      this.setStage(1, "Догоните школьный автобус и держитесь рядом", 80);
    }
  }

  private spawnGhost() {
    const pl = this.game.player;
    const a = rnd(0, 6.28);
    const d = rnd(18, 48);
    const p = inCity(pl.x + Math.cos(a) * d, pl.z + Math.sin(a) * d);
    const color = [0x8affc1, 0x9ad8ff, 0xd3a6ff][Math.floor(Math.random() * 3)];
    const g = new THREE.Group();
    const m = basic(color, 0.72);
    orb(g, m, 0, 1, 0, 1, 1.15, 1);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.2, 10), m);
    tail.rotation.x = Math.PI;
    tail.position.y = -0.4;
    g.add(tail);
    const eye = basic(0x0b0d12);
    for (const s of [-0.35, 0.35]) orb(g, eye, s, 1.25, 0.88, 0.17, 0.24, 0.12);
    orb(g, eye, 0, 0.7, 0.92, 0.28, 0.18, 0.1);
    for (const s of [-1, 1]) orb(g, m, s * 1.15, 0.7, 0.2, 0.5, 0.25, 0.25);
    this.group.add(g);
    this.ghosts.push({ g, x: p.x, z: p.z, hp: 1, phase: rnd(0, 9) });
  }

  private spawnMonster() {
    const pl = this.game.player;
    const p = inCity(pl.x - 45, pl.z - 45);
    const g = new THREE.Group();
    const white = new THREE.MeshLambertMaterial({ color: 0xf4f4f8, emissive: 0x6b6b7a, fog: false });
    const dark = lam(0x1f2030);
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      orb(leg, white, 0, -4, 0, 2.6, 4.6, 2.8);
      orb(leg, white, 0, -8, 0.8, 2.8, 1.6, 3.4);
      leg.position.set(s * 3, 9.5, 0);
      leg.name = s < 0 ? "legL" : "legR";
      g.add(leg);
      const arm = new THREE.Group();
      orb(arm, white, s * 1.4, -3, 0, 1.9, 4, 2);
      orb(arm, white, s * 2.2, -7, 0, 2.2);
      arm.position.set(s * 5.4, 18.5, 0);
      arm.name = s < 0 ? "armL" : "armR";
      g.add(arm);
    }
    orb(g, white, 0, 14, 0, 6.2, 7, 5.2);
    orb(g, white, 0, 24, 0, 4.2);
    for (const s of [-1, 1]) {
      orb(g, basic(0xff2244), s * 1.6, 24.8, 3.7, 0.75, 0.55, 0.5);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(1, 3.4, 8), dark);
      horn.position.set(s * 2.8, 28, 0);
      horn.rotation.z = -s * 0.5;
      g.add(horn);
    }
    box(g, dark, 0, 22.4, 3.9, 3.2, 0.8, 0.5);
    for (let i = -2; i <= 2; i++) box(g, white, i * 0.6, 22.7, 4.2, 0.3, 0.4, 0.2);
    g.traverse((o) => (o.castShadow = true));
    this.group.add(g);
    this.monster = g;
    this.monsterPos = p;
    this.game.audio.play("roar");
    this.zoom = 1.85;
  }

  private spawnUfo(i: number, size: number) {
    const pl = this.game.player;
    const g = new THREE.Group();
    orb(g, lam(0x9ca3af), 0, 0, 0, size, size * 0.3, size);
    orb(g, basic(0x67e8f9, 0.8), 0, size * 0.25, 0, size * 0.45);
    for (let k = 0; k < 8; k++) orb(g, basic(k % 2 ? 0x4ade80 : 0xf472b6), Math.cos(k * 0.785) * size * 0.85, -size * 0.1, Math.sin(k * 0.785) * size * 0.85, size * 0.08);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(size * 1.25, 14, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x86efac, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = -7;
    g.add(beam);
    this.group.add(g);
    return { g, x: pl.x + Math.cos(i * 1.6) * 30, z: pl.z + Math.sin(i * 1.6) * 30, p: i * 2.1 };
  }

  private nextPickup(color: number) {
    if (this.pickup) this.group.remove(this.pickup);
    this.goal = this.roadSpot(35, 90);
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.1), basic(color));
    core.position.y = 2.2;
    core.name = "core";
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 16, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    pillar.position.y = 8;
    g.add(core, pillar);
    g.position.set(this.goal.x, height(this.goal.x, this.goal.z), this.goal.z);
    this.group.add(g);
    this.pickup = g;
  }

  private spawnRex() {
    const g = new THREE.Group();
    const skin = lam(0x3f6b2a);
    const belly = lam(0xb7a15a);
    const dark = lam(0x1f2937);
    orb(g, skin, 0, 4.2, 0, 1.8, 2, 3.2);
    orb(g, belly, 0, 3.6, 0.6, 1.5, 1.4, 2.4);
    box(g, skin, 0, 5.6, 2.6, 1.6, 2.4, 1.6).rotation.x = 0.55;
    box(g, skin, 0, 7, 4, 1.9, 1.3, 2.6);
    const jaw = box(g, belly, 0, 6.1, 4.1, 1.6, 0.45, 2.3);
    jaw.name = "jaw";
    for (let i = 0; i < 5; i++) for (const s of [-0.7, 0.7]) box(g, basic(0xffffff), s, 6.42, 3.3 + i * 0.45, 0.18, 0.3, 0.18);
    for (const s of [-0.85, 0.85]) box(g, basic(0xfacc15), s, 7.35, 4.4, 0.25, 0.35, 0.35);
    for (let i = 0; i < 5; i++) box(g, skin, 0, 4.2 - i * 0.25, -3 - i * 1.1, 1.5 - i * 0.26, 1.4 - i * 0.22, 1.3);
    for (const s of [-1.5, 1.5]) {
      const leg = new THREE.Group();
      box(leg, skin, 0, -1, 0, 0.9, 2.2, 1.4);
      box(leg, skin, 0, -2.8, 0.2, 0.6, 1.8, 0.7);
      box(leg, dark, 0, -3.6, 0.6, 0.9, 0.4, 1.6);
      leg.position.set(s, 3.8, -0.3);
      leg.name = s < 0 ? "legL" : "legR";
      g.add(leg);
      box(g, skin, s * 0.8, 4.2, 2.6, 0.3, 0.3, 1.1);
    }
    g.traverse((o) => (o.castShadow = true));
    this.group.add(g);
    this.rex = g;
    const pl = this.game.player;
    this.rexPos = { x: pl.x - Math.sin(pl.h) * 24, z: pl.z - Math.cos(pl.h) * 24, h: pl.h };
    this.trail = [];
    this.game.audio.play("roar");
  }

  private spawnBus() {
    const pl = this.game.player;
    const s = this.roadSpot(25, 50);
    const g = new THREE.Group();
    box(g, lam(0xfacc15), 0, 1.8, 0, 2.6, 2.2, 7);
    box(g, lam(0x1f2937), 0, 2.2, 0, 2.66, 0.9, 6.2);
    box(g, lam(0xf8fafc), 0, 3, 0, 2.5, 0.2, 6.8);
    for (const x of [-1.2, 1.2]) for (const z of [-2.4, 2.4]) box(g, lam(0x111827), x, 0.55, z, 0.4, 1.1, 1.1);
    const sign = signBoard("ДЕТИ", "#dc2626", "", 2.4);
    sign.position.y = 0.6;
    sign.children.slice(2).forEach((c) => (c.visible = false));
    g.add(sign);
    this.group.add(g);
    const route = findRoute(s, pl.h, this.roadSpot(100, 250));
    this.bus = { g, x: s.x, z: s.z, h: 0, pts: route.points, i: 1 };
  }

  private moveBus(dt: number, speed: number) {
    const b = this.bus!;
    let move = speed * dt;
    while (move > 0) {
      const p = b.pts[b.i];
      if (!p) {
        const from = { x: b.x, z: b.z };
        const route = findRoute(from, b.h, this.roadSpot(90, 260));
        b.pts = route.points;
        b.i = 1;
        if (b.pts.length < 2) return;
        continue;
      }
      const d = Math.hypot(p.x - b.x, p.z - b.z);
      if (d <= move) {
        b.x = p.x;
        b.z = p.z;
        b.i++;
        move -= d;
      } else {
        b.h = Math.atan2(p.x - b.x, p.z - b.z);
        b.x += ((p.x - b.x) / d) * move;
        b.z += ((p.z - b.z) / d) * move;
        move = 0;
      }
    }
    b.g.position.set(b.x, height(b.x, b.z), b.z);
    b.g.rotation.y = b.h;
  }

  addTime(s: number) {
    if (this.time !== null) this.time = Math.max(5, this.time + s);
  }

  /** спецприём водителя (клавиша V) */
  ability() {
    const pl = this.game.player;
    const y = height(pl.x, pl.z) + 2;
    this.puff(pl.x, y, pl.z, 0x93c5fd, 2, 0.6, 0, 26, 0.7);
    if (this.def.id === "ghosts") {
      for (const q of this.ghosts) if (this.dist(q) < 34) q.hp = Math.max(0.01, q.hp - 0.55);
      if (this.monster && this.dist(this.monsterPos) < 60) this.hp = Math.max(1, this.hp - 9);
    } else if (this.def.id === "aliens") this.emp = 6;
    else if (this.def.id === "dino") {
      this.hitCd = 5.5;
      this.game.audio.play("roar");
    } else if (this.stage === 1) {
      this.slow = 6;
      this.addTime(8);
      this.game.audio.play("siren");
    } else {
      this.addTime(10);
      this.game.audio.play("siren");
    }
  }

  // ---------- ход задания ----------
  update(dt: number) {
    if (this.over) return;
    this.t += dt;
    this.hitCd = Math.max(0, this.hitCd - dt);
    this.emp = Math.max(0, this.emp - dt);
    this.slow = Math.max(0, this.slow - dt);
    for (const p of [...this.puffs]) {
      p.life -= dt;
      p.m.position.y += p.rise * dt;
      p.m.scale.addScalar(p.grow * dt);
      (p.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, p.life / p.max) * 0.85;
      if (p.life <= 0) {
        this.group.remove(p.m);
        (p.m.material as THREE.Material).dispose();
        this.puffs.splice(this.puffs.indexOf(p), 1);
      }
    }
    if (this.time !== null && (this.time -= dt) <= 0) return this.fail("время вышло");
    if (this.pickup) {
      const core = this.pickup.getObjectByName("core")!;
      core.rotation.y += dt * 3;
      core.position.y = 2.2 + Math.sin(this.t * 3) * 0.4;
    }
    if (this.def.id === "ghosts") this.updateGhosts(dt);
    else if (this.def.id === "aliens") this.updateAliens(dt);
    else if (this.def.id === "dino") this.updateDino(dt);
    else this.updateHero(dt);
  }

  private updateGhosts(dt: number) {
    const pl = this.game.player;
    this.ambient(dt, 55, 1.3, true);
    const inRange: Ghost[] = [];
    for (const q of this.ghosts) {
      const d = this.dist(q);
      // привидения кружат и понемногу удирают
      const a = Math.atan2(q.z - pl.z, q.x - pl.x) + Math.sin(this.t + q.phase) * 1.4;
      const flee = d < 26 ? 4.5 : d > 55 ? -9 : 1.5;
      const p = inCity(q.x + Math.cos(a) * flee * dt, q.z + Math.sin(a) * flee * dt);
      q.x = p.x;
      q.z = p.z;
      q.g.position.set(q.x, height(q.x, q.z) + 3 + Math.sin(this.t * 3 + q.phase), q.z);
      q.g.rotation.y = Math.atan2(pl.x - q.x, pl.z - q.z);
      q.g.scale.setScalar(0.55 + q.hp * 0.65);
      if (d < 24) inRange.push(q);
    }
    inRange.sort((a, b) => this.dist(a) - this.dist(b));
    const targets: THREE.Vector3[] = inRange.slice(0, 3).map((q) => q.g.position.clone());
    for (const q of inRange.slice(0, 3)) {
      q.hp -= dt * 0.6;
      if (q.hp <= 0) {
        this.caught++;
        this.game.stunts.burst(q.x, q.g.position.y, q.z, 70);
        this.game.audio.play("pop");
        this.group.remove(q.g);
        this.ghosts.splice(this.ghosts.indexOf(q), 1);
        if (this.stage === 1) this.game.chat.react("ghost");
      }
    }
    if (this.monster) {
      const m = this.monsterPos;
      const d = this.dist(m);
      // великан бродит по кварталам
      const h = this.t * 0.18;
      const p = inCity(m.x + Math.cos(h) * 4 * dt, m.z + Math.sin(h * 0.7) * 4 * dt);
      this.monsterPos = p;
      const y = height(p.x, p.z);
      this.monster.position.set(p.x, y + Math.abs(Math.sin(this.t * 2.2)) * 0.7, p.z);
      this.monster.rotation.y = Math.atan2(pl.x - p.x, pl.z - p.z);
      for (const [name, s] of [["legL", 1], ["legR", -1], ["armL", -1], ["armR", 1]] as const)
        this.monster.getObjectByName(name)!.rotation.x = Math.sin(this.t * 2.2) * 0.3 * s;
      if (Math.sin(this.t * 2.2) * Math.sin((this.t - dt) * 2.2) < 0) this.boom(p.x + rnd(-7, 7), p.z + rnd(-7, 7), 1.2);
      if (d < 38) {
        this.hp -= dt * 6.5;
        const chest = new THREE.Vector3(p.x, y + 15, p.z);
        while (targets.length < 3) targets.push(chest.clone().add(new THREE.Vector3(rnd(-2, 2), rnd(-3, 5), rnd(-2, 2))));
        if (Math.random() < dt * 4) this.puff(chest.x + rnd(-4, 4), chest.y + rnd(-4, 8), chest.z + rnd(-4, 4), 0xfef08a, 0.8, 0.4, 1, 6);
      }
      this.monster.scale.setScalar(0.6 + 0.4 * Math.max(0, this.hp / 100));
      this.focus = d < 75 ? { x: p.x, z: p.z, y: 14 } : null;
      this.goalT -= dt;
      if (this.goalT <= 0) {
        this.goalT = 1;
        this.goal = this.spot(p);
      }
      this.counter = `Великан: ${Math.ceil(Math.max(0, this.hp))}%`;
      this.progress = 1 - this.hp / 100;
      if (this.hp <= 0) {
        for (let i = 0; i < 9; i++) this.game.stunts.burst(p.x + rnd(-8, 8), y + rnd(8, 26), p.z + rnd(-8, 8), 110);
        this.boom(p.x, p.z, 2.5);
        this.say("Есть!!! Великан лопнул! Вы — лучший водитель во всех измерениях!");
        return this.win();
      }
    } else {
      while (this.ghosts.length < 6) this.spawnGhost();
      this.counter = `Поймано ${this.caught} из 10`;
      this.progress = this.caught / 10;
      this.goalT -= dt;
      if (this.goalT <= 0 && this.ghosts.length) {
        this.goalT = 2;
        const near = [...this.ghosts].sort((a, b) => this.dist(a) - this.dist(b))[0];
        this.goal = this.spot(near);
      }
      if (this.caught >= 10) {
        this.spawnMonster();
        this.say("Приборы зашкаливают… Боже, это Белый Великан! Подъезжайте вплотную!");
        this.setStage(2, "Уложите Белого Великана: держитесь ближе 38 метров", 90);
        this.game.chat.react("monster");
      }
    }
    // лучи протонных установок
    const y = height(pl.x, pl.z) + this.hover + 2.4;
    this.beams.forEach((segs, i) => {
      const to = targets[i];
      const from = new THREE.Vector3(pl.x, y, pl.z);
      let prev = from.clone();
      segs.forEach((s, k) => {
        s.visible = !!to;
        if (!to) return;
        const f = (k + 1) / segs.length;
        const next = from.clone().lerp(to, f);
        if (k < segs.length - 1) next.add(new THREE.Vector3(rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(-0.6, 0.6)));
        s.position.copy(prev).add(next).multiplyScalar(0.5);
        s.scale.set(0.18, 0.18, prev.distanceTo(next));
        s.lookAt(next);
        prev = next;
      });
    });
    if (targets.length && Math.random() < dt * 5) this.game.audio.play("zap");
  }

  private updateAliens(dt: number) {
    const pl = this.game.player;
    this.ambient(dt, 50, 2.6, true);
    let beamed = false;
    this.ufos.forEach((u, i) => {
      const tx = this.stage === 2 && i === 0 ? u.x : pl.x + Math.cos(this.t * 0.6 + u.p) * 13;
      const tz = this.stage === 2 && i === 0 ? u.z : pl.z + Math.sin(this.t * 0.8 + u.p) * 13;
      const d = Math.hypot(tx - u.x, tz - u.z) || 1;
      const step = Math.min(d, 11 * dt);
      u.x += ((tx - u.x) / d) * step;
      u.z += ((tz - u.z) / d) * step;
      const mother = this.stage === 2 && i === 0;
      u.g.position.set(u.x, height(u.x, u.z) + (mother ? 22 : 14), u.z);
      u.g.rotation.y += dt * 1.5;
      u.g.children[u.g.children.length - 1].visible = this.emp <= 0;
      if (!mother && this.emp <= 0 && this.dist(u) < 3.6) beamed = true;
    });
    this.speedMul = beamed ? 0.45 : 1.35;
    this.hover = beamed ? Math.min(2.2, this.hover + dt * 3) : Math.max(0, this.hover - dt * 4);
    if (beamed && this.hitCd <= 0) {
      this.hitCd = 2;
      if (this.time !== null) this.time -= 4;
      this.game.toast("🛸 Луч захватил машину! −4 с", "bad");
      this.game.chat.react("alien");
    }
    if (this.stage === 1) {
      this.counter = `Ячейки ${this.caught} из 8`;
      this.progress = this.caught / 8;
      if (this.goal && this.dist(this.goal) < 6) {
        this.caught++;
        this.game.audio.play("cash");
        this.game.stunts.burst(this.goal.x, height(this.goal.x, this.goal.z) + 3, this.goal.z, 60);
        if (this.caught < 8) this.nextPickup(0x4ade80);
        else {
          this.nextPickup(0xf43f5e);
          const mother = this.spawnUfo(9, 11);
          mother.x = this.goal!.x;
          mother.z = this.goal!.z;
          this.ufos.unshift(mother);
          this.zoom = 1.45;
          this.say("Заряд готов. Вон их флагман — встаньте прямо под ним!");
          this.setStage(2, "Подъедьте под флагман и заложите заряд", 60);
        }
      }
    } else if (this.goal && this.dist(this.goal) < 7) {
      const m = this.ufos[0];
      for (let i = 0; i < 10; i++) this.game.stunts.burst(m.x + rnd(-10, 10), height(m.x, m.z) + rnd(8, 24), m.z + rnd(-10, 10), 100);
      for (let i = 0; i < 4; i++) this.boom(m.x + rnd(-8, 8), m.z + rnd(-8, 8), 1.8);
      this.say("Флагман уничтожен! Планета вам должна. Но чаевые — наличными из бюджета.");
      this.win();
    }
  }

  private updateDino(dt: number) {
    const pl = this.game.player;
    if (this.stage === 1) {
      this.progress = Math.min(1, this.game.kmh / 88);
      this.counter = `${this.game.kmh} из 88 км/ч`;
      if (this.game.kmh >= 88) {
        for (let i = 0; i < 6; i++) this.puff(pl.x, height(pl.x, pl.z) + 1.5, pl.z, i % 2 ? 0x93c5fd : 0xffffff, 1 + i * 0.6, 0.6 + i * 0.1, 0, 22, 0.9);
        this.game.audio.play("thunder");
        this.game.audio.play("zap");
        this.game.env.mood = { sky: 0xd9682f, sun: 0xffa14a, sunI: 1.9, amb: 0xd89a6a, ambI: 1.4, fog: 0.3, storm: false, rain: false };
        this.spawnRex();
        this.zoom = 1.3;
        this.phase = true;
        this.nextPickup(0x60a5fa);
        this.say("Сработало! Мезозой! А это… ох. Собираем хронокристаллы, и быстро!");
        this.setStage(2, "Соберите 5 хронокристаллов и не дайтесь тираннозавру", 110);
        this.game.chat.react("dino");
      }
      return;
    }
    this.ambient(dt, 55, 1.6, true);
    // тираннозавр бежит по вашим следам
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(last.x - pl.x, last.z - pl.z) > 2) this.trail.push({ x: pl.x, z: pl.z });
    const r = this.rexPos;
    const gap = this.dist(r);
    let step = (gap > 40 ? 22 : gap > 18 ? 13 : 9) * dt * (this.hitCd > 2 ? 0 : 1);
    while (step > 0 && this.trail.length) {
      const p = this.trail[0];
      const d = Math.hypot(p.x - r.x, p.z - r.z);
      if (d <= step) {
        this.trail.shift();
        step -= d;
        r.x = p.x;
        r.z = p.z;
      } else {
        r.h = Math.atan2(p.x - r.x, p.z - r.z);
        r.x += ((p.x - r.x) / d) * step;
        r.z += ((p.z - r.z) / d) * step;
        step = 0;
      }
    }
    const rex = this.rex!;
    rex.position.set(r.x, height(r.x, r.z), r.z);
    rex.rotation.y = r.h;
    for (const [n, s] of [["legL", 1], ["legR", -1]] as const) rex.getObjectByName(n)!.rotation.x = Math.sin(this.t * 9) * 0.6 * s;
    rex.getObjectByName("jaw")!.position.y = 6.1 - Math.max(0, Math.sin(this.t * 5)) * 0.6;
    if (gap < 5.5 && this.hitCd <= 0) {
      this.hitCd = 4;
      this.shields--;
      this.game.audio.play("crash");
      this.game.audio.play("roar");
      this.game.toast(`🦖 Укус! Прочности осталось: ${this.shields}`, "bad");
      if (this.shields <= 0) return this.fail("тираннозавр пообедал машиной");
    }
    this.counter = `Кристаллы ${this.caught} из 5 · прочность ${"❤".repeat(this.shields)}`;
    this.progress = this.caught / 5;
    if (this.goal && this.dist(this.goal) < 6) {
      this.caught++;
      this.game.audio.play("cash");
      if (this.caught < 5) this.nextPickup(0x60a5fa);
      else {
        this.game.audio.play("zap");
        this.say("Домой! Держитесь… Есть! Наше время. Только пахнет динозавром.");
        this.win();
      }
    }
  }

  private updateHero(dt: number) {
    const g = this.game;
    if (this.stage === 1) {
      const close = this.dist(this.bus!) < 12;
      this.moveBus(dt, (this.slow > 0 ? 0.6 : 1) * (this.progress > 0.5 ? 6 : 10));
      this.progress = Math.max(0, Math.min(1, this.progress + (close ? dt / 6 : -dt / 20)));
      this.counter = close ? "Рядом! Держитесь…" : `До автобуса ${Math.round(this.dist(this.bus!))} м`;
      this.goalT -= dt;
      if (this.goalT <= 0) {
        this.goalT = 1;
        this.goal = this.spot(this.bus!);
      }
      if (this.progress >= 1) {
        g.audio.play("horn");
        this.say("Автобус остановился! Все целы! Теперь пожар — там человек!");
        this.fireAt = this.roadSpot(50, 110);
        this.goal = this.fireAt;
        this.setStage(2, "Мчитесь к горящему дому и остановитесь рядом", 60);
      }
    } else if (this.stage === 2) {
      this.moveBus(dt, 0);
      const f = this.fireAt!;
      const fx = f.x + 7;
      const fz = f.z - 7;
      if (Math.random() < dt * 14) this.puff(fx + rnd(-2, 2), height(fx, fz) + rnd(2, 6), fz + rnd(-2, 2), Math.random() < 0.5 ? 0xf97316 : 0xfacc15, rnd(0.5, 1.2), 0.8, 4, 0.6);
      if (Math.random() < dt * 5) this.puff(fx, height(fx, fz) + 7, fz, 0x33333b, 1.5, 3, 4, 1.2, 0.6);
      this.counter = "Пожар!";
      this.progress = 0;
      if (this.dist(f) < 8 && Math.abs(g.player.speed) < 2) {
        g.audio.play("door");
        this.say("Кхе-кхе… Спасибо! Мне очень надо в больницу, и поскорее!");
        this.goal = this.roadSpot(90, 170);
        const sign = signBoard("БОЛЬНИЦА", "#dc2626", "приёмный покой");
        sign.position.set(this.goal.x + 5, height(this.goal.x, this.goal.z), this.goal.z - 5);
        sign.rotation.y = Math.PI / 4;
        this.group.add(sign);
        this.setStage(3, "Довезите пострадавшего до больницы", 55);
      }
    } else {
      this.counter = "Пассажир держится";
      this.progress = this.goal ? Math.max(0, 1 - this.dist(this.goal) / 170) : 0;
      if (this.goal && this.dist(this.goal) < 8 && Math.abs(g.player.speed) < 2) {
        for (let i = 0; i < 10; i++) {
          const p = person(this.goal.x + rnd(-6, 6), this.goal.z + rnd(-6, 6), { pose: "dance", free: true, color: i % 2 ? 0xf8fafc : 0x3b82f6 });
          this.people.push(p);
          g.crowd.add(p);
        }
        this.say("Вы спасли мне жизнь! А вон и камеры… Кажется, вы теперь знаменитость.");
        this.win();
      }
    }
  }

  // ---------- финал ----------
  private win() {
    this.over = true;
    this.game.finishSpecial(true);
  }
  fail(reason: string) {
    if (this.over) return;
    this.over = true;
    this.game.toast(`${this.def.icon} Провал: ${reason}`, "bad");
    this.game.finishSpecial(false);
  }

  dispose() {
    this.over = true;
    this.game.scene.remove(this.group);
    this.carFx.removeFromParent();
    this.game.env.mood = null;
    if (this.people.length) {
      const list = this.people;
      setTimeout(() => this.game.crowd.remove(list), 6000);
    }
  }
}
