import type { V2 } from "./map";
import { findRoute, randomSpot, type Spot } from "./nav";

export interface CarDef {
  id: string;
  name: string;
  model: string;
  price: number;
  maxSpeed: number; // м/с
  accel: number;
  brake: number;
  grip: number;
  fuel: number; // % топлива на метр
  mult: number; // тариф
  comfort: number; // 0..1 гасит неудобства
  desc: string;
}

export const CARS: CarDef[] = [
  { id: "start", name: "Седан «Старт»", model: "car_taxi", price: 0, maxSpeed: 23, accel: 8, brake: 17, grip: 8, fuel: 0.022, mult: 1, comfort: 0, desc: "Верная жёлтая лошадка" },
  { id: "hatch", name: "Хэтчбек «Шустрик»", model: "car_hatchback", price: 9000, maxSpeed: 25, accel: 10, brake: 19, grip: 10, fuel: 0.015, mult: 1.05, comfort: 0.05, desc: "Манёвренный и экономный" },
  { id: "compact", name: "Компакт «Бирюза»", model: "compact", price: 16000, maxSpeed: 26, accel: 10, brake: 20, grip: 10.5, fuel: 0.016, mult: 1.2, comfort: 0.18, desc: "Новая, тихая и приятная" },
  { id: "comfort", name: "Универсал «Комфорт»", model: "car_stationwagon", price: 26000, maxSpeed: 26, accel: 9.5, brake: 20, grip: 9.5, fuel: 0.02, mult: 1.35, comfort: 0.3, desc: "Мягкий ход, тариф +35%" },
  { id: "van", name: "Минивэн «Семейный»", model: "van", price: 45000, maxSpeed: 24, accel: 8.5, brake: 20, grip: 9, fuel: 0.026, mult: 1.6, comfort: 0.4, desc: "Большие компании платят больше" },
  { id: "business", name: "Седан «Бизнес»", model: "car_sedan", price: 70000, maxSpeed: 30, accel: 12, brake: 23, grip: 11, fuel: 0.022, mult: 1.8, comfort: 0.45, desc: "VIP-клиенты довольны" },
];

export type UpgradeId = "engine" | "brakes" | "suspension" | "tank" | "climate" | "audio";
export interface ShopItem<Id> {
  id: Id;
  name: string;
  icon: string;
  desc: string;
  cost: number[];
  /** что даёт каждый из трёх уровней */
  levels: [string, string, string];
}
export const UPGRADES: ShopItem<UpgradeId>[] = [
  { id: "engine", name: "Двигатель", icon: "⚙️", desc: "Бодрее стартует и разгоняется.", cost: [2500, 6000, 14000], levels: ["+10% разгон", "+20% разгон", "+30% разгон"] },
  { id: "brakes", name: "Тормоза", icon: "🛑", desc: "Короче тормозной путь.", cost: [1500, 4000, 9000], levels: ["+12% торможение", "+24% торможение", "+36% торможение"] },
  { id: "suspension", name: "Подвеска", icon: "🛞", desc: "Пассажир меньше чувствует манёвры.", cost: [2000, 5000, 11000], levels: ["мягкость +12%", "мягкость +24%", "мягкость +36%"] },
  { id: "tank", name: "Эко-мотор", icon: "⛽", desc: "Топлива уходит меньше.", cost: [1800, 4500, 8000], levels: ["−18% расход", "−36% расход", "−54% расход"] },
  { id: "climate", name: "Климат-контроль", icon: "❄️", desc: "Уют в салоне в непогоду.", cost: [1500, 3500, 7000], levels: ["+15% чаевые в непогоду", "+30% чаевые в непогоду", "+45% чаевые в непогоду"] },
  { id: "audio", name: "Аудиосистема", icon: "🔊", desc: "Хороший звук поднимает чаевые.", cost: [1200, 3000, 6000], levels: ["+8% чаевые с радио", "+16% чаевые с радио", "+24% чаевые с радио"] },
];

export type BizId = "dispatch" | "wash" | "service" | "station" | "ads";
export const BUSINESS: (ShopItem<BizId> & { income: number[] })[] = [
  { id: "dispatch", name: "Диспетчерская", icon: "📡", desc: "Ловит больше заказов по городу.", cost: [3000, 9000, 20000], income: [0, 0, 0, 0],
    levels: ["заказы на 20% чаще", "+35% чаще, 4 заказа в списке", "+50% чаще, тариф +5%"] },
  { id: "wash", name: "Автомойка", icon: "🧽", desc: "Чистая машина нравится клиентам, мойка приносит доход.", cost: [4000, 10000, 22000], income: [0, 40, 90, 170],
    levels: ["40 ₽/ч, чаевые чаще на 8%", "90 ₽/ч, чаевые чаще на 16%", "170 ₽/ч, чаевые чаще на 24%"] },
  { id: "service", name: "Свой автосервис", icon: "🔧", desc: "Машина изнашивается медленнее, ремонт чужих машин даёт доход.", cost: [6000, 15000, 30000], income: [0, 60, 130, 240],
    levels: ["износ −25%, 60 ₽/ч", "износ −45%, 130 ₽/ч", "износ −65%, 240 ₽/ч"] },
  { id: "station", name: "Своя АЗС", icon: "🏪", desc: "Топливо по себестоимости и выручка с колонок.", cost: [8000, 20000, 42000], income: [0, 80, 180, 320],
    levels: ["топливо −20%, 80 ₽/ч", "топливо −40%, 180 ₽/ч", "топливо −60%, 320 ₽/ч"] },
  { id: "ads", name: "Рекламный щит", icon: "📢", desc: "Узнаваемый бренд берёт дороже.", cost: [2500, 7000, 16000], income: [0, 0, 0, 0],
    levels: ["тариф +4%", "тариф +8%", "тариф +12%"] },
];
export const OFFICE_ITEM: ShopItem<"office"> = {
  id: "office", name: "Офис таксопарка", icon: "🏢", desc: "Места для наёмных водителей — они зарабатывают сами.", cost: [0, 8000, 25000],
  levels: ["2 водителя", "5 водителей", "8 водителей"],
};

export interface Driver {
  name: string;
  skill: number; // 1..5
  earned: number;
}
export const DRIVER_NAMES = ["Ашот", "Марина", "Палыч", "Диляра", "Костя", "Ольга", "Руслан", "Света"];
export const hireCost = (n: number) => Math.round((7000 * Math.pow(1.45, n)) / 100) * 100;
export const officeCost = [0, 8000, 25000];
export const officeSlots = [2, 5, 8];
export const driverIncome = (d: Driver) => 45 + d.skill * 22; // ₽ за игровой час
export const DRIVER_DAILY = 450;
export const LICENSE_DAILY = 300;

export type WeatherId = "clear" | "cloudy" | "rain" | "storm" | "fog" | "snow";
export const WEATHER: Record<WeatherId, { label: string; icon: string; price: number; grip: number; tip: number; weight: number }> = {
  clear: { label: "Ясно", icon: "☀️", price: 1, grip: 1, tip: 1, weight: 34 },
  cloudy: { label: "Облачно", icon: "☁️", price: 1, grip: 1, tip: 1, weight: 22 },
  rain: { label: "Дождь", icon: "🌧️", price: 1.2, grip: 0.82, tip: 1.2, weight: 18 },
  storm: { label: "Гроза", icon: "⛈️", price: 1.5, grip: 0.74, tip: 1.4, weight: 8 },
  fog: { label: "Туман", icon: "🌫️", price: 1.15, grip: 0.95, tip: 1.1, weight: 9 },
  snow: { label: "Снег", icon: "❄️", price: 1.35, grip: 0.66, tip: 1.3, weight: 9 },
};

export function timeInfo(hour: number) {
  if (hour >= 22 || hour < 6) return { label: "Ночной тариф", mult: 1.35 };
  if ((hour >= 7 && hour < 10) || (hour >= 17 && hour < 20)) return { label: "Час пик", mult: 1.25 };
  return { label: "Дневной тариф", mult: 1 };
}

export type PaxType = "normal" | "hurry" | "careful" | "vip" | "party";
export const PAX: Record<PaxType, { label: string; icon: string; note: string; fare: number; tip: number; comfort: number; speed: number; time: number }> = {
  normal: { label: "Обычный", icon: "🙂", note: "Довезите нормально", fare: 1, tip: 0.4, comfort: 1, speed: 1, time: 1 },
  hurry: { label: "Спешит", icon: "⏱️", note: "Опаздываю! Можно побыстрее", fare: 1.15, tip: 0.55, comfort: 0.5, speed: 0.15, time: 2.2 },
  careful: { label: "Осторожный", icon: "🧓", note: "Только без лихачества", fare: 1, tip: 0.6, comfort: 1.7, speed: 1.9, time: 0.3 },
  vip: { label: "VIP", icon: "💼", note: "Ожидаю безупречный сервис", fare: 1.7, tip: 0.7, comfort: 1.4, speed: 1.2, time: 1.2 },
  party: { label: "С вечеринки", icon: "🥳", note: "Плавнее, меня укачивает…", fare: 1.1, tip: 0.5, comfort: 1.9, speed: 0.8, time: 0.3 },
};

const NAMES = ["Анна", "Игорь", "Мария", "Дмитрий", "Елена", "Сергей", "Алина", "Тимур", "Вера", "Никита", "Галина Петровна", "Артём", "Ксения", "Михаил", "Лев Борисович", "Зарина"];

export interface Order {
  id: number;
  name: string;
  type: PaxType;
  pickup: Spot;
  dropoff: Spot;
  distance: number;
  fare: number;
  breakdown: { label: string; value: string }[];
  eta: number; // секунд на поездку
  expires: number; // реальные секунды игры
}

let nextId = 1;
export function makeOrder(opts: {
  from: V2;
  heading: number;
  hour: number;
  weather: WeatherId;
  car: CarDef;
  rating: number;
  now: number;
  /** надбавка от своего бизнеса */
  bonus?: number;
  demand?: (p: V2) => { title: string; mult: number } | null;
}): Order {
  let pickup = randomSpot();
  for (let k = 0; k < 40; k++) {
    const d = Math.hypot(pickup.x - opts.from.x, pickup.z - opts.from.z);
    if (d > 35 && d < 190) break;
    pickup = randomSpot();
  }
  let dropoff = randomSpot();
  for (let k = 0; k < 40 && Math.hypot(pickup.x - dropoff.x, pickup.z - dropoff.z) < 110; k++) dropoff = randomSpot();
  const distance = findRoute(pickup, Math.PI / 2, dropoff).length;

  const night = opts.hour >= 22 || opts.hour < 5;
  const roll = Math.random();
  let type: PaxType = roll < 0.45 ? "normal" : roll < 0.68 ? "hurry" : roll < 0.88 ? "careful" : "vip";
  if (type === "vip" && opts.rating < 4.3) type = "normal";
  if (night && Math.random() < 0.4) type = "party";

  const t = timeInfo(opts.hour);
  const w = WEATHER[opts.weather];
  const p = PAX[type];
  const base = 120 + distance * 1.2;
  const rm = opts.rating >= 4.7 ? 1.12 : opts.rating < 3.5 ? 0.85 : 1;
  const ev = opts.demand?.(pickup) ?? null;
  const fare = Math.round((base * t.mult * w.price * p.fare * opts.car.mult * rm * (ev?.mult ?? 1) * (opts.bonus ?? 1)) / 10) * 10;
  const x = (v: number) => "×" + v.toFixed(2);
  const breakdown = [
    { label: `Подача + ${Math.round(distance)} м`, value: Math.round(base) + " ₽" },
    { label: t.label, value: x(t.mult) },
    { label: w.label, value: x(w.price) },
    { label: "Класс авто", value: x(opts.car.mult) },
  ];
  if (p.fare !== 1) breakdown.push({ label: p.label, value: x(p.fare) });
  if (rm !== 1) breakdown.push({ label: "Ваш рейтинг", value: x(rm) });
  if (ev) breakdown.push({ label: ev.title, value: x(ev.mult) });
  if (opts.bonus && opts.bonus !== 1) breakdown.push({ label: "Бренд", value: x(opts.bonus) });

  return {
    id: nextId++,
    name: NAMES[Math.floor(Math.random() * NAMES.length)],
    type,
    pickup,
    dropoff,
    distance,
    fare,
    breakdown,
    eta: Math.round(distance / (type === "hurry" ? 9 : 7) + 20),
    expires: opts.now + 45 + Math.random() * 30,
  };
}

export interface SaveData {
  money: number;
  day: number;
  minutes: number;
  owned: string[];
  car: string;
  upgrades: Record<UpgradeId, number>;
  drivers: Driver[];
  office: number;
  ratings: number[];
  rides: number;
  tips: number;
  fuel: number;
  health: number;
  business: Record<BizId, number>;
  autoAccept: boolean;
}

export const newSave = (): SaveData => ({
  money: 1500,
  day: 1,
  minutes: 8 * 60,
  owned: ["start"],
  car: "start",
  upgrades: { engine: 0, brakes: 0, suspension: 0, tank: 0, climate: 0, audio: 0 },
  drivers: [],
  office: 0,
  ratings: [],
  rides: 0,
  tips: 0,
  fuel: 100,
  health: 100,
  business: { dispatch: 0, wash: 0, service: 0, station: 0, ads: 0 },
  autoAccept: false,
});

const KEY = "taxi-tycoon-save-v1";
export function loadSave(): SaveData | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? { ...newSave(), ...JSON.parse(s) } : null;
  } catch {
    return null;
  }
}
export function storeSave(s: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* хранилище недоступно */
  }
}

export const avgRating = (r: number[]) => (r.length ? r.reduce((a, b) => a + b, 0) / r.length : 5);
