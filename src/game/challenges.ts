// Челленджи: светящиеся точки на карте. Подъехал, нажал кнопку — и на время.
import * as THREE from "three";
import type { Game } from "./engine";
import { EDGES, height, pointOn } from "./map";
import { project, randomSpot, type Spot } from "./nav";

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
  /** точки маршрута по порядку */
  route?: [number, number][];
}

export const CHALLENGES: ChallengeDef[] = [
  { id: "sprint", icon: "🏁", title: "Кольцевой спринт", desc: "Пройдите 6 контрольных точек", at: [-176, 56], time: 75, goal: 6, reward: 1500, xp: 70, color: 0x22d3ee },
  { id: "coins", icon: "🪙", title: "Охота за монетами", desc: "Соберите 8 монет по кварталам", at: [28, -124], time: 80, goal: 8, reward: 1300, xp: 60, color: 0xfacc15 },
  { id: "drift", icon: "🌀", title: "Король заноса", desc: "Наберите 250 очков дрифта (пробел + поворот)", at: [28, -68], time: 60, goal: 250, reward: 1600, xp: 70, color: 0xf472b6 },
  { id: "speed", icon: "⚡", title: "Радар на шоссе", desc: "Разгонитесь до 105 км/ч (Shift — нитро)", at: [232, 0], time: 35, goal: 105, reward: 1400, xp: 60, color: 0xfb923c },
  { id: "cake", icon: "🎂", title: "Свадебный торт", desc: "Довезите торт без единого удара", at: [128, 120], time: 70, goal: 1, reward: 2000, xp: 85, color: 0xf9a8d4 },
  { id: "jumps", icon: "🚀", title: "Летающее такси", desc: "Пролетите сквозь 2 кольца на трамплинах", at: [272, 0], time: 120, goal: 2, reward: 2400, xp: 90, color: 0xa78bfa },
  { id: "village", icon: "🥛", title: "Молоко, пока не скисло", desc: "Из Берёзовки в аэропорт на время", at: [470, 80], time: 40, goal: 1, reward: 1800, xp: 80, color: 0x86efac },
  { id: "roofstars", icon: "⭐", title: "Небесный сборщик", desc: "Соберите 8 звёзд на крышах (трамплин рядом)", at: [8, -68], time: 100, goal: 8, reward: 3200, xp: 110, color: 0xfde047 },
  { id: "nearmiss", icon: "😎", title: "На волоске", desc: "10 раз пронеситесь впритирку к машинам без удара", at: [-120, 0], time: 90, goal: 10, reward: 2200, xp: 85, color: 0xf87171 },
  { id: "nitro", icon: "🔥", title: "Пламенный мотор", desc: "Продержите нитро 7 секунд суммарно", at: [340, 36], time: 60, goal: 7, reward: 1500, xp: 60, color: 0xff7a1a },
  { id: "zen", icon: "🧘", title: "Дзен-водитель", desc: "700 м без единой царапины и не быстрее 60 км/ч", at: [-176, -68], time: 90, goal: 700, reward: 1700, xp: 75, color: 0x34d399 },
  { id: "slalom", icon: "🚧", title: "Слалом на Южной", desc: "Пройдите 10 ворот змейкой", at: [-226, 176], time: 45, goal: 10, reward: 1900, xp: 80, color: 0x38bdf8,
    route: [[-205, 173], [-190, 179], [-175, 173], [-160, 179], [-145, 173], [-130, 179], [-115, 173], [-100, 179], [-85, 173], [-68, 176]] },
  { id: "tour", icon: "🗺️", title: "Большой загородный тур", desc: "Пять достопримечательностей за один заезд", at: [210, 0], time: 110, goal: 5, reward: 3400, xp: 120, color: 0xc4b5fd,
    route: [[262, 0], [420, 80], [540, 116], [618, 60], [486, 10]] },
  { id: "parcels", icon: "📦", title: "Срочные посылки", desc: "5 доставок, каждая добавляет 12 секунд", at: [0, 56], time: 40, goal: 5, reward: 2600, xp: 100, color: 0xfbbf24 },
];

export const MEDALS = ["", "🥉", "🥈", "🥇"];
/** пороги медалей: доля потраченного времени */
export const medalFor = (spent: number, limit: number) => (spent <= limit * 0.55 ? 3 : spent <= limit * 0.75 ? 2 : 1);
/** «челлендж дня» платит вдвойне один раз */
export const dailyOf = (day: number) => CHALLENGES[(day * 5 + 3) % CHALLENGES.length].id;

const snap = (at: [number, number], name: string): Spot => {
  const pr = project({ x: at[0], z: at[1] });
  const s = { edge: pr.edge, s: pr.s, side: 1 as const, name, x: at[0], z: at[1] };
  return s;
};

function beacon(color: number, big = false) {
  const g = new THREE.Group();
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(big ? 2.4 : 1.5, big ? 2.4 : 1.5, big ? 14 : 8, 20, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  pillar.position.y = big ? 7 : 4;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(big ? 1 : 0.8), new THREE.MeshBasicMaterial({ color }));
  core.position.y = big ? 4.5 : 2.2;
  core.name = "core";
  g.add(pillar, core);
  return g;
}

export class Challenges {
  /** точка, у которой сейчас стоит машина */
  near: ChallengeDef | null = null;
  active: { def: ChallengeDef; left: number; value: number; health: number; jumps: number; drift: number } | null = null;
  goal: Spot | null = null;
  private game: Game;
  private marks = new THREE.Group();
  private target: THREE.Group | null = null;
  private passed = new Map<object, number>();
  private last = { x: 0, z: 0 };
  private t = 0;

  constructor(game: Game) {
    this.game = game;
    game.scene.add(this.marks);
    for (const c of CHALLENGES) {
      const b = beacon(c.color, true);
      b.position.set(c.at[0], height(c.at[0], c.at[1]), c.at[1]);
      b.name = c.id;
      this.marks.add(b);
    }
  }

  private setTarget(s: Spot | null) {
    if (this.target) this.game.scene.remove(this.target);
    this.target = null;
    this.goal = s;
    if (!s || !this.active) return;
    this.target = beacon(this.active.def.color);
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
    const c = pointOn(EDGES[s.edge], s.s);
    return { ...s, x: c.x, z: c.z, name: this.active!.def.title };
  }

  accept() {
    const c = this.near;
    if (!c || this.active) return;
    const s = this.game.save;
    this.active = { def: c, left: c.time, value: 0, health: s.health, jumps: s.jumps, drift: this.game.driftScore };
    this.near = null;
    this.marks.visible = false;
    this.passed.clear();
    this.last = { x: this.game.player.x, z: this.game.player.z };
    if (c.route) this.setTarget(snap(c.route[0], c.title));
    if (c.id === "parcels") this.setTarget(this.nextSpot(this.game.player));
    if (c.id === "roofstars") {
      this.game.rooftops.refill();
      this.active.jumps = this.game.rooftops.collected;
      this.game.toast("Трамплин — во дворе к северу от вас", "info");
    }
    if (c.id === "sprint" || c.id === "coins") this.setTarget(this.nextSpot(this.game.player));
    else if (c.id === "cake") this.setTarget(snap([-120, -68], "Свадебный зал"));
    else if (c.id === "village") this.setTarget(snap([560, 10], "Аэропорт «Южный»"));
    this.game.audio.play("order");
    this.game.toast(`${c.icon} ${c.title}: ${c.desc}`, "info");
  }

  cancel() {
    this.finish(false, "отменён");
  }

  private finish(win: boolean, why = "") {
    const a = this.active;
    if (!a) return;
    const c = a.def;
    this.setTarget(null);
    this.active = null;
    this.marks.visible = true;
    const g = this.game;
    if (win) {
      const first = !(c.id in g.save.records);
      const spent = Math.round((c.time - a.left) * 10) / 10;
      const record = first || spent < g.save.records[c.id];
      if (record) g.save.records = { ...g.save.records, [c.id]: spent };
      // посылки добавляют время, поэтому медаль считаем от полного запаса
      const limit = c.id === "parcels" ? c.time + 48 : c.time;
      const medal = medalFor(c.id === "parcels" ? limit - a.left : spent, limit);
      const had = g.save.medals[c.id] ?? (first ? 0 : 1);
      if (medal > had) g.save.medals = { ...g.save.medals, [c.id]: medal };
      const daily = dailyOf(g.save.day) === c.id && g.save.dailyDone !== g.save.day;
      if (daily) g.save.dailyDone = g.save.day;
      const base = first ? c.reward : Math.round(c.reward * 0.4);
      const upgrade = Math.round(c.reward * 0.4 * Math.max(0, medal - Math.max(1, had)));
      const sum = (base + upgrade) * (daily ? 2 : 1);
      g.save.money += sum;
      g.gainXp(first ? c.xp : Math.round(c.xp * 0.4));
      if (daily) g.toast("📅 Челлендж дня: награда ×2!", "good");
      g.stunts.burst(g.player.x, height(g.player.x, g.player.z) + 4, g.player.z, 200);
      g.audio.play("cash");
      g.toast(`${c.icon} ${MEDALS[medal]} Пройдено за ${spent} с! +${sum} ₽${record && !first ? " · новый рекорд" : ""}`, "good");
    } else {
      g.audio.play("bad");
      g.toast(`${c.icon} Челлендж провален${why ? `: ${why}` : ""}`, "bad");
    }
    g.endChallenge();
  }

  update(dt: number) {
    this.t += dt;
    const g = this.game;
    const pl = g.player;
    this.marks.children.forEach((b, i) => {
      const core = b.getObjectByName("core")!;
      core.rotation.y = this.t * 2 + i;
      core.position.y = 4.5 + Math.sin(this.t * 2 + i) * 0.5;
    });
    if (this.target) this.target.getObjectByName("core")!.rotation.y = this.t * 3;
    this.marks.visible = !this.active && !g.special && !g.school && !g.mission;
    const a = this.active;
    if (!a) {
      const free = !g.ride && !g.mission && !g.special && !g.school;
      const near = free ? CHALLENGES.find((c) => Math.hypot(pl.x - c.at[0], pl.z - c.at[1]) < 9) ?? null : null;
      if (near !== this.near) {
        this.near = near;
        g.emit();
      }
      return;
    }
    const c = a.def;
    if ((a.left -= dt) <= 0) return this.finish(false, "время вышло");
    const reached = !!this.goal && Math.hypot(pl.x - this.goal.x, pl.z - this.goal.z) < 9;
    const step = Math.hypot(pl.x - this.last.x, pl.z - this.last.z);
    this.last = { x: pl.x, z: pl.z };
    if (c.route) {
      const gate = c.id === "slalom" ? 4 : 11;
      if (this.goal && Math.hypot(pl.x - this.goal.x, pl.z - this.goal.z) < gate) {
        a.value++;
        g.audio.play("cash");
        if (a.value >= c.goal) return this.finish(true);
        this.setTarget(snap(c.route[a.value], c.title));
      }
    } else if (c.id === "parcels") {
      if (reached) {
        a.value++;
        a.left += 12;
        g.audio.play("cash");
        if (a.value >= c.goal) return this.finish(true);
        this.setTarget(this.nextSpot(pl, 35, 80));
      }
    } else if (c.id === "roofstars") {
      a.value = g.rooftops.collected - a.jumps;
      if (a.value >= c.goal) return this.finish(true);
    } else if (c.id === "nearmiss") {
      if (g.save.health < a.health - 0.01) return this.finish(false, "задели машину");
      for (const car of g.traffic.cars) {
        const d = Math.hypot(car.x - pl.x, car.z - pl.z);
        if (d > 2.3 && d < 4.6 && Math.abs(pl.speed) > 9 && (this.passed.get(car) ?? 0) < this.t) {
          this.passed.set(car, this.t + 5);
          a.value++;
          g.audio.play("pop");
        }
      }
      if (a.value >= c.goal) return this.finish(true);
    } else if (c.id === "nitro") {
      if (g.boosting) a.value += dt;
      if (a.value >= c.goal) return this.finish(true);
    } else if (c.id === "zen") {
      if (g.save.health < a.health - 0.01) return this.finish(false, "медитация прервана ударом");
      if (g.kmh <= 62) a.value += Math.min(step, 3);
      else a.value = Math.max(0, a.value - step * 2);
      if (a.value >= c.goal) return this.finish(true);
    } else if (c.id === "sprint" || c.id === "coins") {
      if (reached) {
        a.value++;
        g.audio.play("cash");
        if (a.value >= c.goal) return this.finish(true);
        this.setTarget(this.nextSpot(pl, c.id === "coins" ? 25 : 45, c.id === "coins" ? 60 : 90));
      }
    } else if (c.id === "drift") {
      if (g.driftScore > a.drift) a.value += g.driftScore - a.drift;
      a.drift = g.driftScore;
      if (a.value >= c.goal) return this.finish(true);
    } else if (c.id === "speed") {
      a.value = Math.max(a.value, g.kmh);
      if (a.value >= c.goal) return this.finish(true);
    } else if (c.id === "jumps") {
      a.value = g.save.jumps - a.jumps;
      if (a.value >= c.goal) return this.finish(true);
    } else {
      if (c.id === "cake" && g.save.health < a.health - 0.01) return this.finish(false, "торт размазан по салону");
      if (reached && Math.abs(pl.speed) < 3) {
        a.value = 1;
        return this.finish(true);
      }
    }
  }
}
