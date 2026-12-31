import type { Look } from "./cosmetics";
import type { V2 } from "./map";
import { findRoute, makeSpot, project, randomSpot, type Spot } from "./nav";

const COUNTRY_POINTS: [number, number, string][] = [
  [478, 80, "дер. Берёзовка, дом у колодца"],
  [560, 10, "Аэропорт «Южный», терминал"],
  [342, 34, "Ферма дяди Вити"],
  [614, 92, "Турбаза «Озеро»"],
  [330, -92, "Сосновка, околица"],
  [440, -140, "Озёрки, у церкви"],
  [558, -110, "Дальний хутор"],
  [520, 220, "Заречье, пристань"],
  [400, 272, "Медовое, пасечный двор"],
  [270, 220, "Лесной кордон"],
];
function countrySpot(skip?: Spot, from?: V2): Spot {
  let list = COUNTRY_POINTS.filter((p) => p[2] !== skip?.name);
  // подача — только из трёх ближайших точек
  if (from) list = list.sort((a, b) => Math.hypot(a[0] - from.x, a[1] - from.z) - Math.hypot(b[0] - from.x, b[1] - from.z)).slice(0, 3);
  const [x, z, name] = list[Math.floor(Math.random() * list.length)];
  const pr = project({ x, z });
  return { ...makeSpot(pr.edge, pr.s), name };
}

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
  /** минимальный уровень таксиста */
  level?: number;
  /** открывается только этим спецзаданием */
  reward?: string;
}

export const CARS: CarDef[] = [
  { id: "start", name: "Седан «Старт»", model: "car_taxi", price: 0, maxSpeed: 23, accel: 8, brake: 17, grip: 8, fuel: 0.022, mult: 1, comfort: 0, desc: "Верная жёлтая лошадка" },
  { id: "hatch", name: "Хэтчбек «Шустрик»", model: "car_hatchback", price: 9000, maxSpeed: 25, accel: 10, brake: 19, grip: 10, fuel: 0.015, mult: 1.05, comfort: 0.05, desc: "Манёвренный и экономный" },
  { id: "compact", name: "Компакт «Бирюза»", model: "compact", price: 16000, maxSpeed: 26, accel: 10, brake: 20, grip: 10.5, fuel: 0.016, mult: 1.2, comfort: 0.18, desc: "Новая, тихая и приятная" },
  { id: "comfort", name: "Универсал «Комфорт»", model: "car_stationwagon", price: 26000, maxSpeed: 26, accel: 9.5, brake: 20, grip: 9.5, fuel: 0.02, mult: 1.35, comfort: 0.3, desc: "Мягкий ход, тариф +35%" },
  { id: "van", name: "Минивэн «Семейный»", model: "van", price: 45000, maxSpeed: 24, accel: 8.5, brake: 20, grip: 9, fuel: 0.026, mult: 1.6, comfort: 0.4, desc: "Большие компании платят больше" },
  { id: "business", name: "Седан «Бизнес»", model: "car_sedan", price: 70000, maxSpeed: 30, accel: 12, brake: 23, grip: 11, fuel: 0.022, mult: 1.8, comfort: 0.45, desc: "VIP-клиенты довольны" },
  { id: "retro", name: "Ретро «Бабуля»", model: "x_retro", price: 12000, maxSpeed: 22, accel: 7, brake: 16, grip: 8, fuel: 0.02, mult: 1.15, comfort: 0.2, desc: "Туристы обожают. И фотографируют.", level: 3 },
  { id: "pickup", name: "Пикап «Работяга»", model: "x_pickup", price: 30000, maxSpeed: 25, accel: 9, brake: 19, grip: 12, fuel: 0.027, mult: 1.4, comfort: 0.15, desc: "Отличное сцепление в любую погоду", level: 6 },
  { id: "sport", name: "Спорткар «Комета»", model: "x_sport", price: 95000, maxSpeed: 36, accel: 16, brake: 26, grip: 13, fuel: 0.03, mult: 1.9, comfort: 0.2, desc: "Самый быстрый в городе", level: 10 },
  { id: "limo", name: "Лимузин «Посол»", model: "x_limo", price: 150000, maxSpeed: 27, accel: 9, brake: 22, grip: 10, fuel: 0.032, mult: 2.6, comfort: 0.7, desc: "Свадьбы, послы, блогеры", level: 14 },
  { id: "monster", name: "Монстр-такси", model: "x_monster", price: 120000, maxSpeed: 29, accel: 13, brake: 22, grip: 14, fuel: 0.038, mult: 2.1, comfort: 0.1, desc: "Пробки? Какие пробки?", level: 12 },
  { id: "ecto", name: "Экто-кэб", model: "x_ecto", price: 0, maxSpeed: 33, accel: 14, brake: 24, grip: 12, fuel: 0.014, mult: 2.2, comfort: 0.4, desc: "Подарок охотников за привидениями", reward: "ghosts" },
];

export type UpgradeId = "engine" | "brakes" | "suspension" | "tank" | "climate" | "audio" | "nitro" | "tires" | "armor" | "sign" | "interior";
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
  { id: "nitro", name: "Нитро-система", icon: "", desc: "Баллоны под капотом. Жмите Shift.", cost: [2200, 5500, 12000], levels: ["запас +35%, зарядка +30%", "запас +70%, зарядка +60%", "запас вдвое, зарядка +90%"] },
  { id: "tires", name: "Дрифт-резина", icon: "", desc: "Пробел + поворот: управляемый занос.", cost: [1600, 4200, 9500], levels: ["деньги за дрифт +50%", "деньги +100%, занос стабильнее", "деньги +150%, нитро от дрифта вдвое"] },
  { id: "armor", name: "Бронеплёнка", icon: "", desc: "Меньше урона от аварий и пуль.", cost: [2000, 5000, 10000], levels: ["урон −20%", "урон −40%", "урон −60%"] },
  { id: "engine", name: "Двигатель", icon: "", desc: "Бодрее стартует и разгоняется.", cost: [2500, 6000, 14000], levels: ["+10% разгон", "+20% разгон", "+30% разгон"] },
  { id: "brakes", name: "Тормоза", icon: "", desc: "Короче тормозной путь.", cost: [1500, 4000, 9000], levels: ["+12% торможение", "+24% торможение", "+36% торможение"] },
  { id: "suspension", name: "Подвеска", icon: "", desc: "Пассажир меньше чувствует манёвры.", cost: [2000, 5000, 11000], levels: ["мягкость +12%", "мягкость +24%", "мягкость +36%"] },
  { id: "tank", name: "Эко-мотор", icon: "", desc: "Топлива уходит меньше.", cost: [1800, 4500, 8000], levels: ["−18% расход", "−36% расход", "−54% расход"] },
  { id: "climate", name: "Климат-контроль", icon: "", desc: "Уют в салоне в непогоду.", cost: [1500, 3500, 7000], levels: ["+15% чаевые в непогоду", "+30% чаевые в непогоду", "+45% чаевые в непогоду"] },
  { id: "sign", name: "Световой короб", icon: "", desc: "Яркие шашечки на крыше видно издалека.", cost: [1400, 3800, 8500], levels: ["тариф +3%", "тариф +6%", "тариф +10%"] },
  { id: "interior", name: "Кожаный салон", icon: "", desc: "Мягкие кресла и зарядка для телефона.", cost: [2400, 6500, 13000], levels: ["чаевые чаще на 10%", "чаевые чаще на 20%", "чаевые чаще на 30%, тряска меньше"] },
  { id: "audio", name: "Аудиосистема", icon: "", desc: "Хороший звук поднимает чаевые.", cost: [1200, 3000, 6000], levels: ["+8% чаевые с радио", "+16% чаевые с радио", "+24% чаевые с радио"] },
];

export type BizId = "dispatch" | "wash" | "service" | "station" | "ads" | "cafe" | "airport" | "charge" | "rent" | "school" | "radio" | "parking" | "merch" | "drone" | "hotel" | "tower";
export const BUSINESS: (ShopItem<BizId> & { income: number[] })[] = [
  { id: "dispatch", name: "Диспетчерская", icon: "", desc: "Ловит больше заказов по городу.", cost: [3000, 9000, 20000], income: [0, 0, 0, 0],
    levels: ["заказы на 20% чаще", "+35% чаще, 4 заказа в списке", "+50% чаще, тариф +5%"] },
  { id: "wash", name: "Автомойка", icon: "", desc: "Чистая машина нравится клиентам, мойка приносит доход.", cost: [4000, 10000, 22000], income: [0, 40, 90, 170],
    levels: ["40 ₽/ч, чаевые чаще на 8%", "90 ₽/ч, чаевые чаще на 16%", "170 ₽/ч, чаевые чаще на 24%"] },
  { id: "service", name: "Свой автосервис", icon: "", desc: "Машина изнашивается медленнее, ремонт чужих машин даёт доход.", cost: [6000, 15000, 30000], income: [0, 60, 130, 240],
    levels: ["износ −25%, 60 ₽/ч", "износ −45%, 130 ₽/ч", "износ −65%, 240 ₽/ч"] },
  { id: "station", name: "Своя АЗС", icon: "", desc: "Топливо по себестоимости и выручка с колонок.", cost: [8000, 20000, 42000], income: [0, 80, 180, 320],
    levels: ["топливо −20%, 80 ₽/ч", "топливо −40%, 180 ₽/ч", "топливо −60%, 320 ₽/ч"] },
  { id: "ads", name: "Рекламный щит", icon: "", desc: "Узнаваемый бренд берёт дороже.", cost: [2500, 7000, 16000], income: [0, 0, 0, 0],
    levels: ["тариф +4%", "тариф +8%", "тариф +12%"] },
];
BUSINESS.push(
  { id: "cafe", name: "Кофейня для таксистов", icon: "", desc: "Пассажирам стаканчик в дорогу, вам выручка.", cost: [3500, 9500, 21000], income: [0, 50, 110, 210],
    levels: ["50 ₽/ч, чаевые +10%", "110 ₽/ч, чаевые +20%", "210 ₽/ч, чаевые +30%"] },
  { id: "airport", name: "Трансфер в аэропорт", icon: "", desc: "Договор с аэропортом на загородные поездки.", cost: [5000, 13000, 28000], income: [0, 30, 70, 140],
    levels: ["загород чаще, тариф +10%", "ещё чаще, тариф +20%", "постоянный поток, тариф +30%"] },
);
BUSINESS.push(
  { id: "charge", name: "Электрозаправки", icon: "", desc: "Станции зарядки по всему городу.", cost: [9000, 22000, 45000], income: [0, 95, 210, 380],
    levels: ["2 станции, 95 ₽/ч", "5 станций, 210 ₽/ч", "сеть по городу, 380 ₽/ч"] },
  { id: "rent", name: "Прокат машин", icon: "", desc: "Свободные машины зарабатывают в аренде.", cost: [15000, 35000, 70000], income: [0, 170, 390, 720],
    levels: ["3 машины, 170 ₽/ч", "8 машин, 390 ₽/ч", "20 машин, 720 ₽/ч"] },
  { id: "school", name: "Своя автошкола", icon: "", desc: "Учите новичков там, где учились сами.", cost: [7000, 18000, 36000], income: [0, 75, 165, 300],
    levels: ["75 ₽/ч, опыт +5%", "165 ₽/ч, опыт +10%", "300 ₽/ч, опыт +15%"] },
  { id: "radio", name: "Студия Cozy FM", icon: "", desc: "Своя волна: реклама приносит деньги.", cost: [12000, 28000, 55000], income: [0, 120, 260, 480],
    levels: ["ночной эфир, 120 ₽/ч", "дневной эфир, 260 ₽/ч", "весь эфир, 480 ₽/ч"] },
);
BUSINESS.push(
  { id: "parking", name: "Платная парковка", icon: "", desc: "Свой двор со шлагбаумом: деньги капают, пока вы катаетесь.", cost: [2800, 7500, 17000], income: [0, 35, 85, 165],
    levels: ["8 мест, 35 ₽/ч", "24 места, 85 ₽/ч", "многоуровневая, 165 ₽/ч"] },
  { id: "merch", name: "Лавка сувениров", icon: "", desc: "Уточки и брелоки с вашим такси.", cost: [4500, 11000, 24000], income: [0, 55, 125, 235],
    levels: ["ларёк, 55 ₽/ч", "магазин, 125 ₽/ч", "бренд города, 235 ₽/ч"] },
  { id: "drone", name: "Доставка дронами", icon: "", desc: "Посылки летают над пробками.", cost: [14000, 32000, 65000], income: [0, 160, 360, 660],
    levels: ["3 дрона, 160 ₽/ч", "9 дронов, 360 ₽/ч", "рой, 660 ₽/ч"] },
  { id: "hotel", name: "Отель «У счётчика»", icon: "", desc: "Гости отеля заказывают только ваше такси.", cost: [22000, 48000, 95000], income: [0, 250, 560, 1000],
    levels: ["12 номеров, 250 ₽/ч", "40 номеров, 560 ₽/ч", "пять звёзд, 1000 ₽/ч"] },
  { id: "tower", name: "Башня Driver", icon: "", desc: "Небоскрёб с вашими шашечками. Вершина империи.", cost: [60000, 120000, 240000], income: [0, 600, 1300, 2400],
    levels: ["10 этажей, 600 ₽/ч", "30 этажей, 1300 ₽/ч, тариф +5%", "шпиль в облаках, 2400 ₽/ч, тариф +10%"] },
);

/** связки: несколько бизнесов вместе дают дополнительный бонус */
export interface Synergy {
  id: string;
  icon: string;
  name: string;
  need: Partial<Record<BizId, number>>;
  desc: string;
  income?: number;
  fare?: number;
  tip?: number;
}
export const SYNERGIES: Synergy[] = [
  { id: "road", icon: "", name: "Придорожный комплекс", need: { wash: 1, service: 1, station: 1 }, desc: "+150 ₽/ч", income: 150 },
  { id: "media", icon: "", name: "Медиахолдинг", need: { ads: 2, radio: 1 }, desc: "тариф +8%", fare: 0.08 },
  { id: "hospitality", icon: "", name: "Гостеприимство", need: { cafe: 2, hotel: 1 }, desc: "чаевые +20%", tip: 0.2 },
  { id: "green", icon: "", name: "Зелёный город", need: { charge: 2, drone: 1 }, desc: "+250 ₽/ч", income: 250 },
  { id: "brand", icon: "", name: "Народный бренд", need: { merch: 2, ads: 1, parking: 1 }, desc: "тариф +5% и чаевые +10%", fare: 0.05, tip: 0.1 },
  { id: "empire", icon: "", name: "Транспортная империя", need: { tower: 1, airport: 2, rent: 2, dispatch: 2 }, desc: "+700 ₽/ч, тариф +10%", income: 700, fare: 0.1 },
];
export const synergyOn = (business: Record<BizId, number>, s: Synergy) => Object.entries(s.need).every(([k, v]) => business[k as BizId] >= v);
export const synergyBonus = (business: Record<BizId, number>, key: "income" | "fare" | "tip") =>
  SYNERGIES.reduce((a, s) => a + (synergyOn(business, s) ? (s[key] ?? 0) : 0), 0);

export const PROMO_MINUTES = 360;
export const promoCost = (level: number) => 800 + level * 250;

export const OFFICE_ITEM: ShopItem<"office"> = {
  id: "office", name: "Офис таксопарка", icon: "", desc: "Места для наёмных водителей — они зарабатывают сами.", cost: [0, 8000, 25000],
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
  clear: { label: "Ясно", icon: "", price: 1, grip: 1, tip: 1, weight: 34 },
  cloudy: { label: "Облачно", icon: "", price: 1, grip: 1, tip: 1, weight: 22 },
  rain: { label: "Дождь", icon: "", price: 1.2, grip: 0.82, tip: 1.2, weight: 18 },
  storm: { label: "Гроза", icon: "", price: 1.5, grip: 0.74, tip: 1.4, weight: 8 },
  fog: { label: "Туман", icon: "", price: 1.15, grip: 0.95, tip: 1.1, weight: 9 },
  snow: { label: "Снег", icon: "", price: 1.35, grip: 0.66, tip: 1.3, weight: 9 },
};

export function timeInfo(hour: number) {
  if (hour >= 22 || hour < 6) return { label: "Ночной тариф", mult: 1.35 };
  if ((hour >= 7 && hour < 10) || (hour >= 17 && hour < 20)) return { label: "Час пик", mult: 1.25 };
  return { label: "Дневной тариф", mult: 1 };
}

export type PaxType = "normal" | "hurry" | "careful" | "vip" | "party";
export const PAX: Record<PaxType, { label: string; icon: string; note: string; fare: number; tip: number; comfort: number; speed: number; time: number }> = {
  normal: { label: "Обычный", icon: "", note: "Довезите нормально", fare: 1, tip: 0.4, comfort: 1, speed: 1, time: 1 },
  hurry: { label: "Спешит", icon: "", note: "Опаздываю! Можно побыстрее", fare: 1.15, tip: 0.55, comfort: 0.5, speed: 0.15, time: 2.2 },
  careful: { label: "Осторожный", icon: "", note: "Только без лихачества", fare: 1, tip: 0.6, comfort: 1.7, speed: 1.9, time: 0.3 },
  vip: { label: "VIP", icon: "", note: "Ожидаю безупречный сервис", fare: 1.7, tip: 0.7, comfort: 1.4, speed: 1.2, time: 1.2 },
  party: { label: "С вечеринки", icon: "", note: "Плавнее, меня укачивает…", fare: 1.1, tip: 0.5, comfort: 1.9, speed: 0.8, time: 0.3 },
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
  /** уровень трансфера в аэропорт */
  airport?: number;
}): Order {
  let pickup = randomSpot();
  for (let k = 0; k < 40; k++) {
    const d = Math.hypot(pickup.x - opts.from.x, pickup.z - opts.from.z);
    if (d > 35 && d < 190) break;
    pickup = randomSpot();
  }
  // из-за города чаще берём загородных клиентов
  if (opts.from.x > 215 && Math.random() < 0.7) pickup = countrySpot(undefined, opts.from);
  let dropoff = randomSpot();
  for (let k = 0; k < 40 && Math.hypot(pickup.x - dropoff.x, pickup.z - dropoff.z) < 110; k++) dropoff = randomSpot();
  const air = opts.airport ?? 0;
  if (pickup.x < 200 && Math.random() < 0.18 + air * 0.07) dropoff = countrySpot(pickup);
  const country = pickup.x > 200 || dropoff.x > 200;
  const countryMult = country ? 1.3 + air * 0.1 : 1;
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
  const fare = Math.round((base * t.mult * w.price * p.fare * opts.car.mult * rm * (ev?.mult ?? 1) * (opts.bonus ?? 1) * countryMult) / 10) * 10;
  const x = (v: number) => "×" + v.toFixed(2);
  const breakdown = [
    { label: `Подача + ${Math.round(distance)} м`, value: Math.round(base) + " ₽" },
    { label: t.label, value: x(t.mult) },
    { label: w.label, value: x(w.price) },
    { label: "Класс авто", value: x(opts.car.mult) },
  ];
  if (country) breakdown.push({ label: "Загородная поездка", value: x(countryMult) });
  if (p.fare !== 1) breakdown.push({ label: p.label, value: x(p.fare) });
  if (rm !== 1) breakdown.push({ label: "Ваш рейтинг", value: x(rm) });
  if (ev) breakdown.push({ label: ev.title, value: x(ev.mult) });
  if (opts.bonus && opts.bonus !== 1) breakdown.push({ label: "Бренд и уровень", value: x(opts.bonus) });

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
  missionsDone: string[];
  /** найденные коллекционные предметы */
  relics?: string[];
  jumps: number;
  drift: number;
  /** уровень таксиста 1..25 и опыт внутри уровня */
  level: number;
  xp: number;
  /** пройдена ли автошкола */
  school: boolean;
  /** история о спецклиенте, которую таксист расскажет в следующей поездке */
  story: string | null;
  /** лучшие результаты челленджей */
  records: Record<string, number>;
  /** сколько раз таксист был героем новостей */
  fame: number;
  /** внешний вид и тюнинг каждой машины */
  looks: Record<string, Look>;
  /** купленные детали и краски */
  parts: string[];
  /** лучшая медаль челленджа: 1 бронза … 3 золото */
  medals: Record<string, number>;
  /** день, в который уже взят приз «челленджа дня» */
  dailyDone: number;
  /** сколько игровых минут ещё идёт рекламная акция */
  promo: number;
  /** открытая сложность челленджей и выигранные кубки */
  tiers: Record<string, number>;
  cups: string[];
  /** стоянки в районах, 0..3 */
  districts: Record<string, number>;
  /** действующие контракты и сколько всего выполнено */
  contracts: { id: string; from: number }[];
  contractsDone: number;
  /** пробег по машинам в метрах — мастерство */
  mileage: Record<string, number>;
  /** чистота машины 0..100 */
  clean: number;
  /** скрытая порядочность водителя, -100..100 */
  karma: number;
  /** покупки, лежащие в салоне */
  bag: Record<string, number>;
  /** уважение улиц и опыт гонщика */
  respect: number;
  raceXp: number;
  /** тюнинг из специальных мастерских */
  tune: string[];
  /** сюжеты поездок, которые уже звучали */
  stories: string[];
  raceBest: Record<string, number>;
  /** оплаченный связями тройной тариф на следующий заказ */
  vipNext: boolean;
}

/** Уровень таксопарка: растёт от поездок и заданий, поднимает тариф */
const RANKS: [number, string][] = [[0, "Новичок"], [8, "Бомбила"], [20, "Профи"], [40, "Ас"], [70, "Легенда"], [120, "Хозяин города"]];
export function companyRank(s: SaveData) {
  const xp = s.rides + s.missionsDone.length * 4;
  let level = 0;
  while (level + 1 < RANKS.length && xp >= RANKS[level + 1][0]) level++;
  const next = RANKS[level + 1]?.[0];
  return { level: level + 1, title: RANKS[level][1], xp, next, progress: next ? (xp - RANKS[level][0]) / (next - RANKS[level][0]) : 1, bonus: 1 + level * 0.03 };
}

export const newSave = (): SaveData => ({
  money: 1500,
  day: 1,
  minutes: 8 * 60,
  owned: ["start"],
  car: "start",
  upgrades: { engine: 0, brakes: 0, suspension: 0, tank: 0, climate: 0, audio: 0, nitro: 0, tires: 0, armor: 0, sign: 0, interior: 0 },
  drivers: [],
  office: 0,
  ratings: [],
  rides: 0,
  tips: 0,
  fuel: 100,
  health: 100,
  business: { dispatch: 0, wash: 0, service: 0, station: 0, ads: 0, cafe: 0, airport: 0, charge: 0, rent: 0, school: 0, radio: 0, parking: 0, merch: 0, drone: 0, hotel: 0, tower: 0 },
  autoAccept: false,
  missionsDone: [],
  jumps: 0,
  drift: 0,
  level: 1,
  xp: 0,
  school: false,
  story: null,
  records: {},
  fame: 0,
  looks: {},
  parts: [],
  medals: {},
  dailyDone: 0,
  promo: 0,
  tiers: {},
  cups: [],
  districts: {},
  contracts: [],
  contractsDone: 0,
  mileage: {},
  clean: 100,
  karma: 0,
  bag: {},
  respect: 0,
  raceXp: 0,
  tune: [],
  stories: [],
  raceBest: {},
  vipNext: false,
});

const KEY = "taxi-tycoon-save-v1";
export function loadSave(): SaveData | null {
  try {
    const s = localStorage.getItem(KEY);
    if (!s) return null;
    const base = newSave();
    const old = JSON.parse(s);
    // в старых сохранениях нет новых прокачек и бизнесов
    // кто уже катался, тому автошкола не нужна
    return { ...base, school: (old.rides ?? 0) > 0, ...old, upgrades: { ...base.upgrades, ...old.upgrades }, business: { ...base.business, ...old.business } };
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
