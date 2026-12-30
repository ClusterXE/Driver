// Расширение tycoon: стоянки в районах, контракты и мастерство машин.
import type { SaveData, ShopItem } from "./economy";
import type { V2 } from "./map";

export type DistrictId = "downtown" | "oldtown" | "suburb" | "industrial" | "waterfront" | "country";

export const DISTRICTS: (ShopItem<DistrictId> & { income: number[] })[] = [
  { id: "downtown", name: "Стоянка в центре", icon: "🏙️", desc: "Свои места у небоскрёбов и банков.", cost: [6000, 16000, 34000], income: [0, 70, 160, 300], levels: ["тариф в центре +8%, 70 ₽/ч", "тариф +16%, 160 ₽/ч", "тариф +25%, 300 ₽/ч"] },
  { id: "oldtown", name: "Стоянка в старом городе", icon: "⛪", desc: "Туристы выходят прямо к вашим шашечкам.", cost: [4500, 12000, 26000], income: [0, 55, 125, 230], levels: ["тариф в районе +8%, 55 ₽/ч", "тариф +16%, 125 ₽/ч", "тариф +25%, 230 ₽/ч"] },
  { id: "suburb", name: "Стоянка в пригороде", icon: "🏡", desc: "Соседи заказывают по старой дружбе.", cost: [2600, 7500, 18000], income: [0, 35, 80, 160], levels: ["тариф в районе +8%, 35 ₽/ч", "тариф +16%, 80 ₽/ч", "тариф +25%, 160 ₽/ч"] },
  { id: "industrial", name: "Пост у промзоны", icon: "🏭", desc: "Ночные смены всегда кого-то везут.", cost: [3500, 9500, 22000], income: [0, 45, 105, 200], levels: ["тариф в районе +8%, 45 ₽/ч", "тариф +16%, 105 ₽/ч", "тариф +25%, 200 ₽/ч"] },
  { id: "waterfront", name: "Причал на набережной", icon: "⛵", desc: "Пассажиры с речных трамваев.", cost: [5500, 14000, 30000], income: [0, 65, 145, 270], levels: ["тариф у реки +8%, 65 ₽/ч", "тариф +16%, 145 ₽/ч", "тариф +25%, 270 ₽/ч"] },
  { id: "country", name: "Загородная контора", icon: "🌾", desc: "Дальние поездки из деревни и аэропорта.", cost: [8000, 21000, 45000], income: [0, 95, 215, 400], levels: ["тариф за городом +8%, 95 ₽/ч", "тариф +16%, 215 ₽/ч", "тариф +25%, 400 ₽/ч"] },
];

export function districtOf(p: V2): DistrictId {
  if (p.x > 200) return "country";
  if (p.z > -68 && p.z < 4) return "waterfront";
  if (p.x < -120) return "suburb";
  if (p.x < -64) return "industrial";
  if (p.x > 120 || (p.z > 56 && p.x > 56)) return "downtown";
  return "oldtown";
}
export const districtMult = (s: SaveData, p: V2) => 1 + [0, 0.08, 0.16, 0.25][s.districts[districtOf(p)] ?? 0];
export const districtIncome = (s: SaveData) => DISTRICTS.reduce((a, d) => a + d.income[s.districts[d.id] ?? 0], 0);

export interface Contract {
  id: string;
  icon: string;
  name: string;
  desc: string;
  goal: number;
  reward: number;
  xp: number;
  /** превью для карточки */
  model: string;
  stat: (s: SaveData) => number;
}
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

export const CONTRACTS: Contract[] = [
  { id: "rides", icon: "🚕", name: "Смена без перекуров", desc: "Выполните поездки.", goal: 5, reward: 2200, xp: 60, model: "sign", stat: (s) => s.rides },
  { id: "tips", icon: "💸", name: "Щедрые клиенты", desc: "Заработайте чаевые.", goal: 1200, reward: 1800, xp: 50, model: "interior", stat: (s) => s.tips },
  { id: "km", icon: "🛣️", name: "Дальнобой", desc: "Накрутите пробег, километры.", goal: 8, reward: 2000, xp: 55, model: "tires", stat: (s) => Math.floor(sum(s.mileage) / 1000) },
  { id: "jumps", icon: "🚀", name: "Воздушное такси", desc: "Прыгайте по трамплинам и крышам.", goal: 5, reward: 2400, xp: 70, model: "nitro", stat: (s) => s.jumps },
  { id: "drift", icon: "🌀", name: "Шоу на асфальте", desc: "Заработайте на дрифте.", goal: 400, reward: 1600, xp: 50, model: "engine", stat: (s) => s.drift },
  { id: "medals", icon: "🏅", name: "Коллекция медалей", desc: "Получите новые медали челленджей.", goal: 3, reward: 3200, xp: 90, model: "merch", stat: (s) => sum(s.medals) },
  { id: "quests", icon: "📺", name: "Городская легенда", desc: "Выполните новые спецзадания.", goal: 2, reward: 5000, xp: 120, model: "radio", stat: (s) => s.missionsDone.length },
  { id: "biz", icon: "🏢", name: "Расширение дела", desc: "Купите уровни бизнесов и стоянок.", goal: 3, reward: 3000, xp: 80, model: "office", stat: (s) => sum(s.business) + sum(s.districts) },
];

/** всегда три действующих контракта */
export function refillContracts(s: SaveData) {
  let changed = false;
  while (s.contracts.length < 3) {
    const busy = new Set(s.contracts.map((c) => c.id));
    const free = CONTRACTS.filter((c) => !busy.has(c.id));
    const next = free[(s.contractsDone * 3 + s.contracts.length) % free.length];
    s.contracts = [...s.contracts, { id: next.id, from: next.stat(s) }];
    changed = true;
  }
  return changed;
}
export const contractReward = (s: SaveData, c: Contract) => Math.round((c.reward * (1 + Math.min(1, s.contractsDone * 0.06))) / 50) * 50;

/** мастерство: чем больше наездил на машине, тем выгоднее на ней работать */
export const MASTERY = [
  { km: 0, name: "Новая", perk: "без бонусов" },
  { km: 2, name: "Обкатана", perk: "тариф +3%" },
  { km: 6, name: "Своя", perk: "тариф +6%, расход −5%" },
  { km: 15, name: "Родная", perk: "тариф +9%, сцепление +0.5" },
  { km: 35, name: "Легенда", perk: "тариф +14%, всё выше" },
];
export function mastery(s: SaveData, car: string) {
  const km = (s.mileage[car] ?? 0) / 1000;
  let level = 0;
  while (level + 1 < MASTERY.length && km >= MASTERY[level + 1].km) level++;
  const next = MASTERY[level + 1];
  return { level, km, next, progress: next ? (km - MASTERY[level].km) / (next.km - MASTERY[level].km) : 1, fare: [0, 0.03, 0.06, 0.09, 0.14][level] };
}
