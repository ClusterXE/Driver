// Наборы магазина на главном экране. Платим только игровыми деньгами и только за то, чего ещё нет.
import type { Look } from "./cosmetics";
import { PAINTS, PARTS } from "./cosmetics";
import { CARS, type SaveData } from "./economy";

export interface Offer {
  id: string;
  name: string;
  /** модель для 3D-витрины */
  model: string;
  note: string;
  car?: string;
  /** краска и детали, которые набор ставит на машину */
  look: Look;
  /** дополнительные краски и детали, идущие в коллекцию */
  extra?: string[];
  /** заодно полный бак, ремонт и мойка */
  service?: boolean;
}

export const OFFERS: Offer[] = [
  { id: "starter", name: "Стартовый набор", model: "start", note: "Свежая краска и белые диски на вашу машину", look: { paint: "red", rims: "rm_white" } },
  { id: "neon", name: "Неон-пак", model: "sport", note: "Три неона и «ультрафиолет» на вашу машину", look: { paint: "violet", neon: "ne_cyan" }, extra: ["ne_pink", "ne_orange"] },
  { id: "retro", name: "Ретро-клуб", model: "retro", note: "Ретро «Бабуля» с багажником и белой краской", car: "retro", look: { paint: "white", rims: "rm_white", roof: "rf_rack" } },
  { id: "country", name: "Загородный пропуск", model: "pickup", note: "Пикап, доска на крышу, бак и кузов в подарок", car: "pickup", look: { paint: "green", roof: "rf_surf" }, service: true },
  { id: "monster", name: "Монстр-сезон", model: "monster", note: "Монстр-такси в «мандарине» на красных дисках", car: "monster", look: { paint: "orange", rims: "rm_red" } },
  { id: "limo", name: "Лимузин VIP", model: "limo", note: "Лимузин «Посол»: антрацит и золотые диски", car: "limo", look: { paint: "black", rims: "rm_gold" } },
];

export const BUNDLE_OFF = 0.15;
export const DAILY_OFF = 0.1;
/** набор дня меняется вместе с игровыми сутками */
export const dealOfDay = (day: number) => OFFERS[Math.abs(day - 1) % OFFERS.length].id;

const priceOf = (id: string) => (PAINTS.find((p) => p.id === id) ?? PARTS.find((p) => p.id === id))?.price ?? 0;

export function offerState(save: SaveData, offer: Offer) {
  const car = CARS.find((c) => c.id === offer.car);
  const ids = [...Object.values(offer.look).filter((v): v is string => typeof v === "string"), ...(offer.extra ?? [])];
  const newParts = ids.filter((id) => !save.parts.includes(id));
  const newCars = car && !save.owned.includes(car.id) ? [car.id] : [];
  const full = (newCars.length ? car!.price : 0) + newParts.reduce((a, id) => a + priceOf(id), 0);
  const off = BUNDLE_OFF + (dealOfDay(save.day) === offer.id ? DAILY_OFF : 0);
  const price = Math.round((full * (1 - off)) / 10) * 10;
  const level = newCars.length ? (car!.level ?? 1) : 1;
  const status: "owned" | "locked" | "poor" | "available" =
    !newCars.length && !newParts.length ? "owned" : save.level < level ? "locked" : save.money < price ? "poor" : "available";
  return { status, price, full, off, level, newCars, newParts, missing: Math.max(0, price - save.money) };
}
