// Вкладка «Магазин» главного меню: наборы за игровые деньги и расходники.
import { useEffect, useRef, useState } from "react";
import { PAINTS, PARTS } from "../game/cosmetics";
import { CARS, promoCost } from "../game/economy";
import type { Game } from "../game/engine";
import { BUNDLE_OFF, DAILY_OFF, OFFERS, dealOfDay, offerState, type Offer } from "../game/offers";
import { mountPreview } from "../game/preview";
import { money } from "./ui";

export function CarShot({ id, className }: { id: string; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => mountPreview(ref.current!, id, 1), [id]);
  return <canvas ref={ref} className={className} />;
}

const nameOf = (id: string) => (PAINTS.find((p) => p.id === id) ?? PARTS.find((p) => p.id === id))?.name ?? id;
const btn = "min-h-11 w-full px-3 py-2 text-[13px] font-black uppercase italic disabled:cursor-not-allowed";

function contents(o: Offer) {
  const ids = [...Object.values(o.look).filter((v): v is string => typeof v === "string"), ...(o.extra ?? [])];
  return [...(o.car ? [CARS.find((c) => c.id === o.car)!.name] : []), ...ids.map(nameOf), ...(o.service ? ["полный бак и ремонт"] : [])];
}

export default function MenuShop({ game }: { game: Game }) {
  const s = game.save;
  const [confirm, setConfirm] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const deal = dealOfDay(s.day);
  const promo = promoCost(s.level);
  const busy = !!(game.ride || game.mission || game.special || game.school);

  const buy = (o: Offer) => {
    if (confirm !== o.id) return setConfirm(o.id);
    setConfirm(null);
    if (game.buyOffer(o.id)) setNote(o.car && busy ? `«${o.name}» куплен. Машину смените после заказа.` : `«${o.name}» куплен и установлен.`);
  };

  const supplies = [
    { id: "fuel", name: "Полный бак", state: `${Math.round(s.fuel)}%`, cost: Math.ceil(game.serviceCost("fuel") * (game.atStation ? 1 : 0.6)), run: () => game.garageService("fuel") },
    { id: "repair", name: "Ремонт кузова", state: `${Math.round(s.health)}%`, cost: Math.ceil(game.serviceCost("repair") * (game.atStation ? 1 : 0.6)), run: () => game.garageService("repair") },
    { id: "wash", name: "Мойка", state: `${Math.round(s.clean)}%`, cost: s.clean >= 99 ? 0 : game.washCost(), run: () => game.washCar() },
    { id: "promo", name: "Рекламная акция", state: s.promo > 0 ? `ещё ${Math.ceil(s.promo / 60)} ч` : "доход ×1.5", cost: s.promo > 0 ? 0 : promo, run: () => game.startPromo() },
  ];

  return (
    <div data-testid="menu-shop" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 bg-[#131313]/92 px-4 py-2">
        <h2 className="text-lg font-black uppercase italic">Наборы · −{BUNDLE_OFF * 100}%</h2>
        <span className="text-[13px] font-bold">На счёте <b data-testid="balance" className="text-lg tabular-nums">{money(s.money)}</b></span>
      </div>
      {note && <div role="status" className="border-l-4 border-white bg-black/85 px-3 py-2 text-[13px]">{note}</div>}
      <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 240px), 1fr))" }}>
        {OFFERS.map((o) => {
          const st = offerState(s, o);
          return (
            <article key={o.id} data-offer={o.id} data-status={st.status} className="flex flex-col bg-[#181818]/95 ring-1 ring-white/10">
              <div className="relative bg-gradient-to-br from-[#4a4a4a] to-[#1a1a1a]">
                <CarShot id={o.model} className="h-28 w-full object-contain" />
                {o.id === deal && st.status !== "owned" && <span className="absolute left-2 top-2 -skew-x-12 bg-white px-2 text-[11px] font-black uppercase italic text-black">Набор дня −{(BUNDLE_OFF + DAILY_OFF) * 100}%</span>}
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-3">
                <b className="text-[15px] font-black uppercase italic leading-tight">{o.name}</b>
                <span className="text-[12px] leading-snug text-slate-300">{o.note}</span>
                <span className="text-[11px] leading-snug text-slate-400">{contents(o).join(" · ")}</span>
                <div className="mt-auto pt-1">
                  {st.status === "owned" ? (
                    <button className={`${btn} ring-1 ring-white/30`} onClick={() => setNote(game.equipOffer(o.id) ? `«${o.name}» установлен.` : "Сначала завершите заказ или задание.")}>Куплено · установить</button>
                  ) : st.status === "locked" ? (
                    <button disabled className={`${btn} bg-white/10 text-slate-400`}>С {st.level} уровня · {money(st.price)}</button>
                  ) : st.status === "poor" ? (
                    <button disabled className={`${btn} bg-white/10 text-slate-400`}>{money(st.price)} · не хватает {money(st.missing)}</button>
                  ) : (
                    <button className={`${btn} ${confirm === o.id ? "bg-white text-black" : "bg-neutral-200 text-black"}`} onClick={() => buy(o)}>
                      {confirm === o.id ? `Подтвердить ${money(st.price)}` : <>Купить <s className="opacity-50">{money(st.full)}</s> {money(st.price)}</>}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <h2 className="bg-[#131313]/92 px-4 py-2 text-lg font-black uppercase italic">Расходники</h2>
      <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 200px), 1fr))" }}>
        {supplies.map((q) => (
          <button key={q.id} data-supply={q.id} disabled={q.cost <= 0 || s.money < q.cost} onClick={(e) => { q.run(); e.currentTarget.blur(); }}
            className="flex min-h-14 items-center justify-between gap-2 bg-[#181818]/95 px-3 py-2 text-left ring-1 ring-white/10 disabled:opacity-45">
            <span><b className="block text-[14px] uppercase italic">{q.name}</b><span className="text-[11px] text-slate-400">{q.state}</span></span>
            <span className="text-[13px] font-black tabular-nums">{q.cost > 0 ? money(q.cost) : "не нужно"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
