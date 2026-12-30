// Ход спецзадания: разговор в чате, повороты сюжета, предметы, шкала и спецприём.
import * as THREE from "three";
import type { Option } from "./dialogue";
import type { Game } from "./engine";
import { EDGES, height, pointOn } from "./map";
import { randomSpot } from "./nav";
import { STORIES_X, type Effect, type Story } from "./storyData";

export interface Caller {
  id: string;
  name: string;
  icon: string;
  title: string;
}

/** разговор до начала задания: детали, торг, согласие или отказ */
export function callOptions(
  story: Story,
  onAccept: (bonusShare: number) => void,
  onDecline: () => void,
  reward: number,
): Option[] {
  let share = 0;
  const yes: Option = { label: story.yes, mood: 0, action: () => onAccept(share) };
  const no: Option = { label: story.no[0], mood: 0, answer: story.no[1], action: onDecline };
  const haggled: Option[] = [yes, no];
  const [hLabel, hAnswer, hShare] = story.haggle;
  const haggle: Option = { label: `${hLabel} (+${Math.round(reward * hShare)} ₽)`, mood: 0, answer: hAnswer, next: haggled, action: () => (share = hShare) };
  const afterAsk: Option[] = [yes, haggle, no];
  const ask: Option = { label: story.ask[0], mood: 0, answer: story.ask[1], next: afterAsk };
  return [yes, ask, haggle, no];
}

interface Item {
  g: THREE.Group;
  x: number;
  z: number;
}

export class QuestStory {
  readonly data: Story;
  meter = 70;
  found = 0;
  bonus = 0;
  cooldown = 4;
  private stage = 0;
  private items: Item[] = [];
  private group = new THREE.Group();
  private t = 0;
  private game: Game;
  private name: string;
  private shield = false;
  private lastHealth: number;
  private pending: { stage: number; t: number } | null = null;

  constructor(game: Game, id: string, name: string, bonus = 0) {
    this.game = game;
    this.name = name;
    this.bonus = bonus;
    this.data = STORIES_X[id];
    this.lastHealth = game.save.health;
    game.scene.add(this.group);
  }

  get total() {
    return this.data.item?.count ?? 0;
  }

  private say(line: string, options?: Option[]) {
    this.game.chat.narrate(this.name, line, 0.6, options);
  }

  private apply(e?: Effect) {
    if (!e) return;
    const g = this.game;
    if (e.m) {
      this.bonus += e.m;
      g.toast(`Бонус за решение: +${e.m} ₽`, "good");
    }
    if (e.t) {
      g.addQuestTime(e.t);
      g.toast(`${e.t > 0 ? "+" : "−"}${Math.abs(e.t)} с к таймеру`, e.t > 0 ? "good" : "bad");
    }
    if (e.v) this.meter = Math.max(0, Math.min(100, this.meter + e.v));
  }

  private spawnItem() {
    const def = this.data.item!;
    const pl = this.game.player;
    let s = randomSpot();
    for (let i = 0; i < 90; i++) {
      const d = Math.hypot(s.x - pl.x, s.z - pl.z);
      if (d > 22 && d < 65) break;
      s = randomSpot();
    }
    const p = pointOn(EDGES[s.edge], s.s);
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: def.color }));
    core.position.y = 1.7;
    core.rotation.set(0.6, 0, 0.6);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.12, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: def.color }));
    ring.position.y = 0.4;
    g.add(core, ring);
    g.position.set(p.x, height(p.x, p.z), p.z);
    this.group.add(g);
    this.items.push({ g, x: p.x, z: p.z });
  }

  /** спецприём по клавише V */
  use() {
    if (this.cooldown > 0) return;
    const a = this.data.ability;
    const g = this.game;
    this.cooldown = a.cd;
    if (a.kind === "special") g.special?.ability();
    else if (a.kind === "time") g.addQuestTime(10);
    else if (a.kind === "smoke") {
      g.shakeChase();
      g.addQuestTime(4);
    } else if (a.kind === "shield") this.shield = true;
    else this.meter = Math.min(100, this.meter + 30);
    for (let i = 0; i < 8; i++) g.stunts.puff(g.player.x + Math.cos(i) * 2, g.carY + 1, g.player.z + Math.sin(i) * 2);
    g.audio.play("zap");
    g.toast(`${a.icon} ${a.line}`, "info");
  }

  get guarded() {
    return this.shield;
  }
  consumeShield() {
    this.shield = false;
  }

  update(dt: number, stage: number) {
    const g = this.game;
    const d = this.data;
    this.t += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (stage !== this.stage) {
      this.stage = stage;
      // сначала прозвучат штатные реплики этапа, потом поворот сюжета
      this.pending = d.chapters[stage] ? { stage, t: 3.5 } : null;
    }
    if (this.pending && (this.pending.t -= dt) <= 0) {
      const ch = d.chapters[this.pending.stage];
      this.pending = null;
      this.say(ch.line, ch.choices.map(([label, answer, effect]) => ({ label, mood: 0, answer, action: () => this.apply(effect) })));
    }

    if (d.item) {
      while (this.items.length < Math.min(2, d.item.count - this.found)) this.spawnItem();
      for (const it of [...this.items]) {
        it.g.children[0].rotation.y += dt * 2.5;
        it.g.children[0].position.y = 1.7 + Math.sin(this.t * 3 + it.x) * 0.3;
        const dist = Math.hypot(g.player.x - it.x, g.player.z - it.z);
        // далеко уехавшие предметы переносим ближе
        if (dist > 120) {
          this.group.remove(it.g);
          this.items.splice(this.items.indexOf(it), 1);
          continue;
        }
        if (dist > 4) continue;
        this.group.remove(it.g);
        this.items.splice(this.items.indexOf(it), 1);
        this.found++;
        this.bonus += d.item.m;
        g.addQuestTime(d.item.t);
        g.audio.play("cash");
        g.stunts.burst(it.x, height(it.x, it.z) + 2, it.z, 50);
        g.toast(`${d.item.icon} ${d.item.name}: ${this.found} из ${d.item.count}${d.item.t ? ` · +${d.item.t} с` : ""}`, "good");
        if (this.found === d.item.count) {
          this.bonus += d.item.m * 2;
          this.say(d.item.all);
        } else if (!g.chat.options.length) this.say(d.item.found[(this.found - 1) % d.item.found.length]);
      }
    }

    if (d.meter) {
      const v = Math.abs(g.player.speed);
      const k = d.meter.kind;
      const hurt = Math.max(0, this.lastHealth - g.save.health);
      let rate = 0;
      if (k === "cool") rate = v < 6 ? -2.2 : -0.7;
      else if (k === "rough") rate = v > 19 ? -3 : 1;
      else if (k === "fast") rate = v > 16 ? 4 : -2.4;
      else rate = v > 17 ? -5 : 2;
      this.meter = Math.max(0, Math.min(100, this.meter + rate * dt - hurt * 9));
    }
    this.lastHealth = g.save.health;
  }

  /** итог: бонус рублями и прощальная реплика */
  finish(win: boolean) {
    this.dispose();
    if (!win) return 0;
    const m = this.data.meter;
    let sum = this.bonus;
    if (m) {
      const good = this.meter >= 45;
      if (good) sum += Math.round((m.m * this.meter) / 100);
      this.say(good ? m.good : m.bad);
    }
    this.say(this.data.epilogue);
    return Math.round(sum);
  }

  dispose() {
    this.game.scene.remove(this.group);
    this.items = [];
    this.pending = null;
    this.game.chat.options = [];
  }
}
