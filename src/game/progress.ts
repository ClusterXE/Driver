// Уровни таксиста 1..25: опыт, рейтинговые пороги и постоянный пассивный доход.
import type { SaveData } from "./economy";

export const MAX_LEVEL = 25;
/** без такого рейтинга на эти уровни не пускают */
export const GATES: Record<number, number> = { 5: 3.5, 8: 3.8, 11: 4.0, 14: 4.2, 17: 4.35, 20: 4.5, 23: 4.6, 25: 4.7 };
export const UNLOCKS: Record<number, string> = {
  3: "ретро «Бабуля» в гараже", 4: "2-й уровень прокачек", 5: "репортёры начинают следить за вами", 6: "пикап в гараже",
  9: "3-й уровень прокачек", 10: "спорткар в гараже", 12: "монстр-такси в гараже", 14: "лимузин в гараже", 25: "легенда города",
};
const TITLES = ["Стажёр", "Водитель", "Бомбила", "Профи", "Ас", "Мастер", "Легенда"];

export const need = (level: number) => 50 + level * 28;
export const levelIncome = (level: number) => (level - 1) * 16;
export const titleOf = (level: number) => TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 4))];
/** уровень, нужный для покупки n-го уровня прокачки (n = 1..3) */
export const tierLevel = (n: number) => [1, 4, 9][n - 1] ?? 1;

/** начисляет опыт; возвращает достигнутые уровни */
export function addXp(save: SaveData, amount: number, rating: number): number[] {
  const gained: number[] = [];
  save.xp += Math.max(0, Math.round(amount * (1 + save.business.school * 0.05)));
  while (save.level < MAX_LEVEL && save.xp >= need(save.level)) {
    if (rating < (GATES[save.level + 1] ?? 0)) {
      save.xp = need(save.level);
      break;
    }
    save.xp -= need(save.level);
    save.level++;
    gained.push(save.level);
  }
  return gained;
}

export function levelInfo(save: SaveData, rating: number) {
  const gate = GATES[save.level + 1];
  const max = save.level >= MAX_LEVEL;
  return {
    level: save.level,
    title: titleOf(save.level),
    xp: max ? need(save.level) : save.xp,
    need: need(save.level),
    progress: max ? 1 : Math.min(1, save.xp / need(save.level)),
    income: levelIncome(save.level),
    /** требуемый рейтинг, если уровень заблокирован именно им */
    blocked: !max && gate && rating < gate ? gate : null,
    max,
  };
}
