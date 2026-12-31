// Порядочность водителя: скрытая шкала от -100 до 100. Складывается из вождения,
// отношения к клиентам и решений. Игрок видит только «кто он», без цифр.
import type { SaveData } from "./economy";

export function addKarma(save: SaveData, delta: number) {
  save.karma = Math.max(-100, Math.min(100, (save.karma ?? 0) + delta));
}

export function reputation(k: number): { side: "good" | "neutral" | "bad"; title: string; note: string } {
  if (k >= 50) return { side: "good", title: "Человек чести", note: "Вам доверяют ключи и секреты" };
  if (k >= 12) return { side: "good", title: "Хороший человек", note: "Вы скорее поможете, чем заработаете" };
  if (k > -12) return { side: "neutral", title: "Сам себе на уме", note: "Пока непонятно, чего от вас ждать" };
  if (k > -50) return { side: "bad", title: "Мутный тип", note: "Выгода у вас на первом месте" };
  return { side: "bad", title: "Плохой парень", note: "Город знает: с вами лучше не спорить" };
}
