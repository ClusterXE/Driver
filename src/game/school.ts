// Автошкола: короткий курс перед первой сменой. Заканчивается учебной поездкой.
import type { Game } from "./engine";
import { findRoute, project, type Spot } from "./nav";

export interface Lesson {
  title: string;
  text: string;
  keys: string[];
  /** доля выполнения 0..1 */
  check: (s: School, dt: number) => number;
  start?: (s: School) => void;
}

const LESSONS: Lesson[] = [
  { title: "Разгон", text: "Нажмите газ и разгонитесь до 30 км/ч.", keys: ["W", "↑"], check: (s) => s.game.kmh / 30 },
  { title: "Торможение", text: "Теперь плавно остановитесь полностью.", keys: ["S", "↓"], check: (s) => (Math.abs(s.game.player.speed) < 0.5 ? 1 : 0) },
  {
    title: "Руление", text: "Поверните: на ходу крутите руль влево и вправо.", keys: ["A", "D"],
    check: (s) => {
      const h = s.game.player.h;
      s.value += Math.min(0.2, Math.abs(Math.atan2(Math.sin(h - s.prev), Math.cos(h - s.prev))));
      s.prev = h;
      return s.value / 2.4;
    },
    start: (s) => (s.prev = s.game.player.h),
  },
  {
    title: "Навигатор", text: "Слева внизу навигатор. Доедьте до метки и остановитесь рядом.", keys: ["W", "A", "S", "D"],
    start: (s) => s.setGoal(55),
    check: (s) => {
      const d = Math.hypot(s.game.player.x - s.goal!.x, s.game.player.z - s.goal!.z);
      return d < 9 && Math.abs(s.game.player.speed) < 1.5 ? 1 : Math.min(0.95, 1 - d / 80);
    },
  },
  {
    title: "Ограничения", text: "В городе не быстрее 60. Держите 20–55 км/ч по дороге 6 секунд. На красный — стоим, по встречке не ездим.", keys: ["W"],
    check: (s, dt) => {
      const v = s.game.kmh;
      s.value = v >= 20 && v <= 55 && !s.game.offroad ? s.value + dt : 0;
      return s.value / 6;
    },
  },
  { title: "Сигнал", text: "Посигнальте пешеходам.", keys: ["H"], check: (s) => (s.honked ? 1 : 0), start: (s) => (s.honked = false) },
  {
    title: "Экзамен", text: "Возьмите учебный заказ в смартфоне сверху (кнопка «Принять» или Enter), заберите инструктора и довезите без нарушений.", keys: ["Enter"],
    start: (s) => s.game.schoolOrder(),
    check: (s) => (s.game.save.rides > s.rides ? 1 : s.game.ride ? (s.game.ride.phase === "toPickup" ? 0.3 : 0.65) : 0),
  },
];

export class School {
  game: Game;
  step = 0;
  progress = 0;
  value = 0;
  prev = 0;
  honked = false;
  goal: Spot | null = null;
  rides: number;
  /** пауза между уроками с похвалой */
  wait = 0;

  constructor(game: Game) {
    this.game = game;
    this.rides = game.save.rides;
  }

  get lesson() {
    return LESSONS[this.step];
  }
  get total() {
    return LESSONS.length;
  }

  setGoal(dist: number) {
    const pl = this.game.player;
    // точка впереди по дороге
    const probe = { x: pl.x + Math.sin(pl.h) * dist, z: pl.z + Math.cos(pl.h) * dist };
    const pr = project(probe);
    const route = findRoute(pl, pl.h, { edge: pr.edge, s: pr.s });
    const end = route.points[route.points.length - 1] ?? probe;
    this.goal = { edge: pr.edge, s: pr.s, side: 1, name: "Учебная метка", x: end.x, z: end.z };
    this.game.resetRoute();
  }

  update(dt: number) {
    if (this.wait > 0) {
      if ((this.wait -= dt) <= 0) {
        this.step++;
        this.value = 0;
        this.progress = 0;
        this.goal = null;
        if (this.step >= LESSONS.length) return this.game.finishSchool();
        this.lesson.start?.(this);
        this.game.emit();
      }
      return;
    }
    // экзаменационный заказ отменён — выдаём новый
    if (this.step === LESSONS.length - 1 && !this.game.ride && !this.game.orders.length && this.game.save.rides === this.rides) this.game.schoolOrder();
    this.progress = Math.max(0, Math.min(1, this.lesson.check(this, dt)));
    if (this.progress >= 1) {
      this.wait = 1.2;
      this.game.audio.play("cash");
      this.game.emit();
    }
  }
}
