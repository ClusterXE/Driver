// Челленджи: на карте вращается тематический предмет. Подъехал, выбрал сложность — и на время.
// Три ступени сложности, медали, рекорды, кубки за серии и «челлендж дня».
import * as THREE from "three";
import type { Game } from "./engine";
import { makeItem, waveItem, type ItemKind } from "./items";
import { EDGES, height, pointOn } from "./map";
import { project, randomSpot, type Spot } from "./nav";

export type ChallengeKind = "collect" | "route" | "deliver" | "special";

export interface ChallengeDef {
  id: string;
  icon: string;
  title: string;
  desc: string;
  at: [number, number];
  time: number;
  goal: number;
  reward: number;
  xp: number;
  color: number;
  item: ItemKind;
  kind: ChallengeKind;
  /** точки маршрута по порядку */
  route?: [number, number][];
  /** прибавка времени за каждую точку */
  bonus?: number;
  /** сколько ударов прощается */
  fragile?: boolean;
  unit?: string;
}

const c = (d: ChallengeDef) => d;

export const CHALLENGES: ChallengeDef[] = [
  c({ id: "sprint", icon: "🏁", title: "Кольцевой спринт", desc: "Пройдите контрольные флаги", at: [-176, 56], time: 75, goal: 6, reward: 1500, xp: 70, color: 0x22d3ee, item: "flag", kind: "collect" }),
  c({ id: "coins", icon: "🪙", title: "Охота за монетами", desc: "Соберите монеты по кварталам", at: [28, -124], time: 80, goal: 8, reward: 1300, xp: 60, color: 0xfacc15, item: "coin", kind: "collect" }),
  c({ id: "drift", icon: "🌀", title: "Король заноса", desc: "Наберите очки дрифта (пробел + поворот)", at: [28, -68], time: 60, goal: 250, reward: 1600, xp: 70, color: 0xf472b6, item: "tire", kind: "special" }),
  c({ id: "speed", icon: "⚡", title: "Радар на шоссе", desc: "Разгонитесь до заданной скорости (Shift — нитро)", at: [232, 0], time: 35, goal: 105, reward: 1400, xp: 60, color: 0xfb923c, item: "radar", kind: "special", unit: "км/ч" }),
  c({ id: "cake", icon: "🎂", title: "Свадебный торт", desc: "Довезите торт без единого удара", at: [128, 120], time: 70, goal: 1, reward: 2000, xp: 85, color: 0xf9a8d4, item: "cake", kind: "deliver", fragile: true }),
  c({ id: "jumps", icon: "🚀", title: "Летающее такси", desc: "Пролетите сквозь кольца на трамплинах", at: [272, 0], time: 120, goal: 2, reward: 2400, xp: 90, color: 0xa78bfa, item: "rocket", kind: "special" }),
  c({ id: "village", icon: "🥛", title: "Молоко, пока не скисло", desc: "Из Берёзовки в аэропорт на время", at: [470, 80], time: 40, goal: 1, reward: 1800, xp: 80, color: 0x86efac, item: "milk", kind: "deliver" }),
  c({ id: "roofstars", icon: "⭐", title: "Небесный сборщик", desc: "Соберите звёзды на крышах", at: [8, -68], time: 100, goal: 8, reward: 3200, xp: 110, color: 0xfde047, item: "star", kind: "special" }),
  c({ id: "nearmiss", icon: "😎", title: "На волоске", desc: "Пронеситесь впритирку к машинам без удара", at: [-120, 0], time: 90, goal: 10, reward: 2200, xp: 85, color: 0xf87171, item: "trophy", kind: "special" }),
  c({ id: "nitro", icon: "🔥", title: "Пламенный мотор", desc: "Продержите нитро заданное число секунд", at: [340, 36], time: 60, goal: 7, reward: 1500, xp: 60, color: 0xff7a1a, item: "fire", kind: "special", unit: "с" }),
  c({ id: "zen", icon: "🧘", title: "Дзен-водитель", desc: "Без царапин и не быстрее 60 км/ч", at: [-176, -68], time: 90, goal: 700, reward: 1700, xp: 75, color: 0x34d399, item: "lotus", kind: "special", unit: "м" }),
  c({ id: "slalom", icon: "🚧", title: "Слалом на Южной", desc: "Пройдите ворота змейкой", at: [-226, 176], time: 45, goal: 10, reward: 1900, xp: 80, color: 0x38bdf8, item: "cone", kind: "route",
    route: [[-205, 173], [-190, 179], [-175, 173], [-160, 179], [-145, 173], [-130, 179], [-115, 173], [-100, 179], [-85, 173], [-68, 176]] }),
  c({ id: "tour", icon: "🗺️", title: "Большой загородный тур", desc: "Пять достопримечательностей за один заезд", at: [210, 0], time: 110, goal: 5, reward: 3400, xp: 120, color: 0xc4b5fd, item: "map", kind: "route",
    route: [[262, 0], [420, 80], [540, 116], [618, 60], [486, 10]] }),
  c({ id: "parcels", icon: "📦", title: "Срочные посылки", desc: "Каждая доставка добавляет 12 секунд", at: [0, 56], time: 40, goal: 5, reward: 2600, xp: 100, color: 0xfbbf24, item: "parcel", kind: "collect", bonus: 12 }),
  c({ id: "ducks", icon: "🦆", title: "Побег резиновых уток", desc: "Верните уток, уплывших из фонтана", at: [-64, 0], time: 85, goal: 7, reward: 1800, xp: 75, color: 0xfacc15, item: "duck", kind: "collect" }),
  c({ id: "balloons", icon: "🎈", title: "Праздник улетел", desc: "Ловите шарики, пока их не унесло", at: [56, 56], time: 45, goal: 6, reward: 2100, xp: 85, color: 0xf43f5e, item: "balloon", kind: "collect", bonus: 6 }),
  c({ id: "gifts", icon: "🎁", title: "Дед Мороз не в сезон", desc: "Соберите потерянные подарки", at: [-176, 120], time: 90, goal: 8, reward: 2300, xp: 90, color: 0x8b5cf6, item: "gift", kind: "collect" }),
  c({ id: "harvest", icon: "🎃", title: "Тыквенная лихорадка", desc: "Соберите урожай вдоль загородных дорог", at: [420, 80], time: 100, goal: 6, reward: 2400, xp: 90, color: 0xf97316, item: "pumpkin", kind: "route",
    route: [[380, 66], [356, 46], [440, 40], [486, 10], [560, 10], [616, 40]] }),
  c({ id: "flowers", icon: "💐", title: "Букет без помятых лепестков", desc: "Довезите цветы без ударов и резких торможений", at: [-120, 176], time: 75, goal: 1, reward: 2200, xp: 90, color: 0xf472b6, item: "flower", kind: "deliver", fragile: true }),
  c({ id: "bridges", icon: "🌉", title: "Четыре моста", desc: "Пересеките все мосты через реку", at: [-120, -68], time: 80, goal: 8, reward: 2500, xp: 95, color: 0x38bdf8, item: "bridge", kind: "route",
    route: [[-176, -55], [-176, -12], [-64, -12], [-64, -55], [0, -55], [0, -12], [128, -12], [128, -55]] }),
  c({ id: "reverse", icon: "🔙", title: "Задом наперёд", desc: "Проедьте задним ходом без ударов", at: [128, 176], time: 50, goal: 90, reward: 1900, xp: 80, color: 0xa3e635, item: "trophy", kind: "special", unit: "м" }),
  c({ id: "park", icon: "🅿️", title: "Ювелирная парковка", desc: "Остановитесь точно у каждого знака", at: [188, 56], time: 75, goal: 4, reward: 2000, xp: 85, color: 0x60a5fa, item: "parking", kind: "special" }),
  c({ id: "eco", icon: "🌿", title: "Зелёная волна", desc: "Доедьте до финиша, не разгоняясь выше 50 км/ч", at: [-232, 0], time: 110, goal: 1, reward: 1900, xp: 80, color: 0x4ade80, item: "leaf", kind: "deliver" }),
  c({ id: "escape", icon: "🧳", title: "Забытый чемодан", desc: "Найдите чемодан и верните хозяину", at: [188, -68], time: 70, goal: 2, reward: 2100, xp: 85, color: 0xd97706, item: "suitcase", kind: "collect", bonus: 15 }),
];

export const TIERS = [
  { name: "Обычный", time: 1, goal: 1, reward: 1 },
  { name: "Сложный", time: 0.86, goal: 1.25, reward: 1.7 },
  { name: "Эксперт", time: 0.74, goal: 1.5, reward: 2.6 },
];

export interface Cup {
  id: string;
  name: string;
  ids: string[];
  reward: number;
}
export const CUPS: Cup[] = [
  { id: "city", name: "Кубок улиц", ids: ["sprint", "coins", "slalom", "parcels"], reward: 4000 },
  { id: "show", name: "Кубок каскадёра", ids: ["drift", "jumps", "nearmiss", "nitro", "reverse"], reward: 6000 },
  { id: "care", name: "Кубок бережного", ids: ["cake", "flowers", "zen", "eco", "park"], reward: 5500 },
  { id: "far", name: "Кубок дальних дорог", ids: ["speed", "village", "tour", "harvest", "bridges"], reward: 7000 },
  { id: "fun", name: "Кубок чудаков", ids: ["roofstars", "ducks", "balloons", "gifts", "escape"], reward: 6500 },
];

export const MEDALS = ["", "🥉", "🥈", "🥇"];
/** пороги медалей: доля потраченного времени */
export const medalFor = (spent: number, limit: number) => (spent <= limit * 0.55 ? 3 : spent <= limit * 0.75 ? 2 : 1);
/** «челлендж дня» платит вдвойне один раз */
export const dailyOf = (day: number) => CHALLENGES[(day * 7 + 3) % CHALLENGES.length].id;
export const recordKey = (id: string, tier: number) => (tier ? `${id}@${tier}` : id);

/** цель и лимит с учётом сложности */
export function tierOf(def: ChallengeDef, tier: number) {
  const t = TIERS[tier];
  const fixedGoal = def.kind === "route" || def.kind === "deliver" || def.id === "escape";
  let goal = fixedGoal ? def.goal : Math.round(def.goal * t.goal);
  if (def.id === "speed") goal = def.goal + tier * 12;
  if (def.id === "jumps") goal = def.goal + tier;
  // на объёмных целях время растёт вместе с целью, но чуть медленнее
  const scale = !fixedGoal && def.id !== "speed" ? (goal / def.goal) * t.time : t.time;
  return { goal, time: Math.round(def.time * scale), reward: Math.round((def.reward * t.reward) / 50) * 50, xp: Math.round(def.xp * t.reward) };
}

const snap = (at: [number, number], name: string): Spot => {
  const pr = project({ x: at[0], z: at[1] });
  return { edge: pr.edge, s: pr.s, side: 1, name, x: at[0], z: at[1] };
};

interface Active {
  def: ChallengeDef;
  tier: number;
  goal: number;
  time: number;
  left: number;
  value: number;
  health: number;
  jumps: number;
  drift: number;
  extra: number;
}

export class Challenges {
  /** точка, у которой сейчас стоит машина */
  near: ChallengeDef | null = null;
  active: Active | null = null;
  goal: Spot | null = null;
  /** выбранная сложность в окне старта */
  pick = 0;
  /** итог последнего заезда — для кнопки «ещё раз» */
  last: { def: ChallengeDef; tier: number; win: boolean; text: string; t: number } | null = null;
  private game: Game;
  private marks = new THREE.Group();
  private target: THREE.Group | null = null;
  private passed = new Map<object, number>();
  private lastPos = { x: 0, z: 0 };
  private lastSpeed = 0;
  private t = 0;

  constructor(game: Game) {
    this.game = game;
    game.scene.add(this.marks);
    for (const def of CHALLENGES) {
      const g = makeItem(def.item, 1.6);
      g.position.set(def.at[0], height(def.at[0], def.at[1]), def.at[1]);
      g.name = def.id;
      this.marks.add(g);
    }
  }

  unlocked(id: string) {
    return this.game.save.tiers[id] ?? (id in this.game.save.records ? 1 : 0);
  }

  private setTarget(s: Spot | null) {
    if (this.target) this.game.scene.remove(this.target);
    this.target = null;
    this.goal = s;
    if (!s || !this.active) return;
    const { def } = this.active;
    this.target = makeItem(def.kind === "deliver" ? "flag" : def.item, 1.45);
    this.target.position.set(s.x, height(s.x, s.z), s.z);
    this.game.scene.add(this.target);
    this.game.resetRoute();
  }

  private nextSpot(from: { x: number; z: number }, min = 40, max = 90) {
    let s = randomSpot();
    for (let i = 0; i < 80; i++) {
      const d = Math.hypot(s.x - from.x, s.z - from.z);
      if (d > min && d < max) break;
      s = randomSpot();
    }
    const p = pointOn(EDGES[s.edge], s.s);
    return { ...s, x: p.x, z: p.z, name: this.active!.def.title };
  }

  accept(def = this.near, tier = this.pick) {
    if (!def || this.active) return;
    const g = this.game;
    tier = Math.min(tier, this.unlocked(def.id), TIERS.length - 1);
    const { goal, time } = tierOf(def, tier);
    this.active = { def, tier, goal, time, left: time, value: 0, health: g.save.health, jumps: g.save.jumps, drift: g.driftScore, extra: 0 };
    this.near = null;
    this.last = null;
    this.marks.visible = false;
    this.passed.clear();
    this.lastPos = { x: g.player.x, z: g.player.z };
    this.lastSpeed = g.player.speed;
    if (def.route) this.setTarget(snap(def.route[0], def.title));
    else if (def.id === "cake") this.setTarget(snap([-120, -68], "Свадебный зал"));
    else if (def.id === "village") this.setTarget(snap([560, 10], "Аэропорт «Южный»"));
    else if (def.id === "flowers") this.setTarget(snap([128, -124], "Невеста у окна"));
    else if (def.id === "eco") this.setTarget(snap([188, 0], "Экопарк"));
    else if (def.kind === "collect" || def.id === "park") this.setTarget(this.nextSpot(g.player));
    if (def.id === "roofstars") {
      g.rooftops.refill();
      this.active.jumps = g.rooftops.collected;
      g.toast("Трамплин — во дворе к северу от вас", "info");
    }
    g.audio.play("order");
    g.toast(`${def.icon} ${def.title} · ${TIERS[tier].name}`, "info");
  }

  cancel() {
    this.finish(false, "отменён");
  }

  /** повторить последний заезд из любой точки */
  retry() {
    const l = this.last;
    if (!l || this.active) return;
    const g = this.game;
    Object.assign(g.player, { x: l.def.at[0], z: l.def.at[1], vx: 0, vz: 0, speed: 0 });
    g.resetDriving();
    this.near = l.def;
    this.accept(l.def, l.tier);
  }

  private finish(win: boolean, why = "") {
    const a = this.active;
    if (!a) return;
    const { def, tier } = a;
    this.setTarget(null);
    this.active = null;
    this.marks.visible = true;
    const g = this.game;
    if (win) {
      const key = recordKey(def.id, tier);
      const info = tierOf(def, tier);
      const first = !(key in g.save.records);
      const spent = Math.round((a.time + a.extra - a.left) * 10) / 10;
      const record = first || spent < g.save.records[key];
      if (record) g.save.records = { ...g.save.records, [key]: spent };
      // у заездов с добавкой времени медаль считаем от полного запаса
      const medal = medalFor(spent, a.time + (def.bonus ?? 0) * Math.max(0, a.goal - 1));
      const had = g.save.medals[def.id] ?? 0;
      if (medal > had) g.save.medals = { ...g.save.medals, [def.id]: medal };
      g.save.tiers = { ...g.save.tiers, [def.id]: Math.max(this.unlocked(def.id), Math.min(2, tier + 1)) };
      const daily = dailyOf(g.save.day) === def.id && g.save.dailyDone !== g.save.day;
      if (daily) g.save.dailyDone = g.save.day;
      const base = first ? info.reward : Math.round(info.reward * 0.35);
      const bonus = medal === 3 ? Math.round(info.reward * 0.25) : 0;
      const sum = (base + bonus) * (daily ? 2 : 1);
      g.save.money += sum;
      g.gainXp(first ? info.xp : Math.round(info.xp * 0.35));
      if (daily) g.toast("📅 Челлендж дня: награда ×2!", "good");
      g.stunts.burst(g.player.x, height(g.player.x, g.player.z) + 4, g.player.z, 200);
      g.audio.play("cash");
      this.last = { def, tier, win, text: `${MEDALS[medal]} ${spent} с · +${sum} ₽${record && !first ? " · рекорд" : ""}`, t: 12 };
      g.toast(`${def.icon} ${MEDALS[medal]} Пройдено! +${sum} ₽`, "good");
      for (const cup of CUPS)
        if (!g.save.cups.includes(cup.id) && cup.ids.every((id) => id in g.save.records)) {
          g.save.cups = [...g.save.cups, cup.id];
          g.save.money += cup.reward;
          g.toast(`🏆 ${cup.name} ваш! +${cup.reward} ₽`, "good");
          g.stunts.burst(g.player.x, height(g.player.x, g.player.z) + 6, g.player.z, 300);
        }
    } else {
      g.audio.play("bad");
      this.last = { def, tier, win, text: why || "не получилось", t: 10 };
      g.toast(`${def.icon} Челлендж провален${why ? `: ${why}` : ""}`, "bad");
    }
    g.endChallenge();
  }

  update(dt: number) {
    this.t += dt;
    const g = this.game;
    const pl = g.player;
    this.marks.children.forEach((b, i) => waveItem(b, this.t, i, 2.8));
    if (this.target) waveItem(this.target, this.t, 0, 2.2);
    this.marks.visible = !this.active && !g.special && !g.school && !g.mission;
    if (this.last && (this.last.t -= dt) <= 0) this.last = null;
    const a = this.active;
    if (!a) {
      const free = !g.ride && !g.mission && !g.special && !g.school && !g.briefing;
      const near = free ? CHALLENGES.find((q) => Math.hypot(pl.x - q.at[0], pl.z - q.at[1]) < 9) ?? null : null;
      if (near !== this.near) {
        this.near = near;
        this.pick = near ? this.unlocked(near.id) : 0;
        g.emit();
      }
      return;
    }
    const { def, goal } = a;
    if ((a.left -= dt) <= 0) return this.finish(false, "время вышло");
    const dist = this.goal ? Math.hypot(pl.x - this.goal.x, pl.z - this.goal.z) : Infinity;
    const reached = dist < 9;
    const step = Math.hypot(pl.x - this.lastPos.x, pl.z - this.lastPos.z);
    this.lastPos = { x: pl.x, z: pl.z };
    const decel = (Math.abs(this.lastSpeed) - Math.abs(pl.speed)) / Math.max(dt, 0.001);
    this.lastSpeed = pl.speed;
    const hurt = g.save.health < a.health - 0.01;
    if (hurt && def.fragile) return this.finish(false, def.id === "cake" ? "торт размазан по салону" : "лепестки осыпались");
    const score = () => {
      a.value++;
      g.audio.play("cash");
      if (def.bonus) {
        a.left += def.bonus;
        a.extra += def.bonus;
      }
    };

    if (def.route) {
      const gate = def.id === "slalom" ? 4 : 11;
      if (dist < gate) {
        score();
        if (a.value >= goal) return this.finish(true);
        this.setTarget(snap(def.route[a.value], def.title));
      }
      return;
    }
    if (def.kind === "collect") {
      if (reached) {
        score();
        if (a.value >= goal) return this.finish(true);
        const short = def.id === "coins" || def.id === "balloons";
        this.setTarget(this.nextSpot(pl, short ? 25 : 40, short ? 60 : 85));
      }
      return;
    }
    switch (def.id) {
      case "roofstars":
        a.value = g.rooftops.collected - a.jumps;
        break;
      case "nearmiss":
        if (hurt) return this.finish(false, "задели машину");
        for (const car of g.traffic.cars) {
          const d = Math.hypot(car.x - pl.x, car.z - pl.z);
          if (d > 2.3 && d < 4.6 && Math.abs(pl.speed) > 9 && (this.passed.get(car) ?? 0) < this.t) {
            this.passed.set(car, this.t + 5);
            a.value++;
            g.audio.play("pop");
          }
        }
        break;
      case "nitro":
        if (g.boosting) a.value += dt;
        break;
      case "zen":
        if (hurt) return this.finish(false, "медитация прервана ударом");
        if (g.kmh <= 62) a.value += Math.min(step, 3);
        else a.value = Math.max(0, a.value - step * 2);
        break;
      case "reverse":
        if (hurt) return this.finish(false, "въехали кормой");
        if (pl.speed < -0.8) a.value += Math.min(step, 3);
        break;
      case "drift":
        if (g.driftScore > a.drift) a.value += g.driftScore - a.drift;
        a.drift = g.driftScore;
        break;
      case "speed":
        a.value = Math.max(a.value, g.kmh);
        break;
      case "jumps":
        a.value = g.save.jumps - a.jumps;
        break;
      case "park":
        if (dist < 4.5 && Math.abs(pl.speed) < 0.6) {
          score();
          if (a.value < goal) this.setTarget(this.nextSpot(pl, 25, 55));
        }
        break;
      default: // доставки
        if (def.id === "eco" && g.kmh > 52) return this.finish(false, "превышен эко-режим");
        if (def.id === "flowers" && decel > 22 && g.kmh > 8) return this.finish(false, "слишком резко затормозили");
        if (reached && Math.abs(pl.speed) < 3) a.value = 1;
    }
    if (a.value >= goal) this.finish(true);
  }
}
