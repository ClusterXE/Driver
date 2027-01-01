// Плашки уличных точек и гонок в стиле игрового меню, приборка заезда и мастерские.
import type { ReactNode } from "react";
import type { Game } from "../game/engine";
import { TUNES, WORKSHOPS, raceLevel } from "../game/racing";
import { GOODS } from "../game/vendors";
import { money } from "./ui";

/** кнопка действия: однотонная, при наведении инвертируется (правило в index.css) */
function Act({ onClick, children, disabled, className = "" }: { onClick: () => void; children: ReactNode; disabled?: boolean; className?: string }) {
  return (
    <button disabled={disabled} onClick={(e) => { onClick(); e.currentTarget.blur(); }}
      className={`border border-white/25 bg-neutral-800 px-3 py-1.5 text-[12px] font-bold uppercase tracking-wide text-white disabled:opacity-35 ${className}`}>
      {children}
    </button>
  );
}

function Plaque({ kicker, title, children }: { kicker: string; title: string; children: ReactNode }) {
  return (
    <div className="fz-panel fz-in w-[340px] max-w-[calc(100vw-16px)] border-2 !border-white/30">
      <div className="bg-white px-3 py-1 text-black">
        <div className="text-[9px] font-bold uppercase tracking-[.22em]">{kicker}</div>
        <div className="fz-title text-[16px]">{title}</div>
      </div>
      <div className="flex flex-col gap-1 p-2">{children}</div>
    </div>
  );
}

function Bag({ game }: { game: Game }) {
  const items = Object.entries(game.save.bag).filter(([id, n]) => n > 0 && GOODS[id]);
  if (!items.length || game.races.active) return null;
  return (
    <div className="fz-panel flex max-w-[340px] flex-wrap items-center justify-center gap-1 p-1">
      <span className="fz-label px-1">Салон</span>
      {items.map(([id, n]) => (
        <button key={id} title={GOODS[id].effect} onClick={(e) => { game.vendors.use(id); e.currentTarget.blur(); }}
          className="border border-white/20 bg-neutral-800 px-1.5 py-0.5 text-[11px] font-bold">
          {GOODS[id].name} ×{n}
        </button>
      ))}
    </div>
  );
}

/** всё, что появляется над радио: лавка, старт гонки, мастерская, содержимое салона */
export function StreetDock({ game, touch }: { game: Game; touch: boolean }) {
  const v = game.vendors.near;
  const r = game.races;
  const race = r.near;
  const shop = r.shop && WORKSHOPS.find((w) => w.id === r.shop);
  const why = race ? r.blocked(race) : null;
  return (
    <div data-ui="dock" className={`pointer-events-none absolute left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1 [&>*]:pointer-events-auto max-[900px]:origin-bottom max-[900px]:scale-[.82] [@media(max-height:560px)]:origin-bottom [@media(max-height:560px)]:scale-[.72] ${touch ? "bottom-40" : game.control === "turns" ? "bottom-32 max-md:bottom-44" : "bottom-16"}`}>
      {!game.ride && race ? (
        <Plaque kicker={race.kind === "street" ? "Ночной стрит" : race.kind === "rally" ? "Ралли" : "Дуэль"} title={race.title}>
          <div className="flex justify-between text-[11px] text-neutral-300"><span>{race.note}</span><span>приз {money(race.prize)}</span></div>
          {game.save.raceBest[race.id] !== undefined && <div className="text-[11px]">Лучшее время: {game.save.raceBest[race.id]} с</div>}
          {why && <div className="text-[11px] text-neutral-400">{why}</div>}
          <Act disabled={!!why} onClick={() => r.start(race.id)}>Участвовать</Act>
        </Plaque>
      ) : v ? (
        <Plaque kicker="Меню" title={v.title}>
          {v.goods.map((id) => (
            <div key={id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold uppercase leading-tight">{GOODS[id].name}</span>
                <span className="block truncate text-[10px] text-neutral-400">{GOODS[id].effect}</span>
              </span>
              <Act className="w-24 shrink-0 !py-1" disabled={game.save.money < GOODS[id].price} onClick={() => game.vendors.buy(id)}>
                {id === "apple" || id === "banana" ? "Взять" : "Купить"} {GOODS[id].price}
              </Act>
            </div>
          ))}
        </Plaque>
      ) : shop ? (
        <Plaque kicker="Спецмастерская" title={shop.name}>
          <Act onClick={() => game.toggleWorkshop(shop.id)}>Заехать в мастерскую</Act>
        </Plaque>
      ) : null}
      <Bag game={game} />
    </div>
  );
}

export function RaceHud({ game }: { game: Game }) {
  const r = game.races;
  const st = r.active;
  const res = r.result;
  return (
    <>
      {st && (
        <div data-ui="race" className="absolute left-1/2 top-16 z-20 flex w-[300px] max-w-[calc(100vw-16px)] -translate-x-1/2 flex-col items-center gap-1 text-white">
          <div className="fz-panel w-full px-3 py-1.5">
            <div className="flex items-baseline justify-between">
              <span className="fz-title text-[13px]">{st.def.title}</span>
              <b className="text-2xl tabular-nums">{st.place}<span className="text-[12px] text-neutral-400"> / {st.def.kind === "plane" ? 2 : st.rivals.length + 1}</span></b>
            </div>
            <div className="relative mt-1 h-1.5 bg-white/15">
              <div className="h-full bg-white" style={{ width: `${(st.next / st.marks.length) * 100}%` }} />
              {st.def.kind === "plane" && <i className="absolute top-[-2px] h-2.5 w-1 bg-neutral-400" style={{ left: `${(st.planeD / st.path.len) * 100}%` }} />}
            </div>
            <div className="mt-1 flex justify-between text-[11px] tabular-nums">
              <span>{st.t.toFixed(1)} с</span>
              <span className="font-bold uppercase">{st.note}</span>
            </div>
          </div>
          <Act className="!py-0.5 !text-[10px]" onClick={() => r.abort()}>Сойти с дистанции</Act>
          {(st.countdown > 0 || st.t < 1) && <div className="fz-title text-7xl drop-shadow-[0_0_24px_#000]">{st.countdown > 0 ? Math.min(3, Math.ceil(st.countdown)) : "Марш!"}</div>}
        </div>
      )}
      {res && !st && (
        <div className="absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 text-white">
          <Plaque kicker={res.title} title={res.place === 1 ? "Победа!" : `Финиш: место ${res.place} из ${res.total}`}>
            <div className="grid grid-cols-2 gap-x-3 text-[13px]">
              <span>Время</span><b className="text-right tabular-nums">{res.time.toFixed(1)} с</b>
              <span>Приз</span><b className="text-right">{money(res.money)}</b>
              <span>Уважение улиц</span><b className="text-right">+{res.respect}</b>
              <span>Опыт гонщика</span><b className="text-right">+{res.xp}</b>
            </div>
            {res.levelUp && <div className="bg-white px-2 py-1 text-center text-[12px] font-bold uppercase text-black">Уровень гонщика {res.levelUp}: новый тюнинг в мастерских</div>}
            <Act onClick={() => { r.result = null; game.emit(); }}>Готово</Act>
          </Plaque>
        </div>
      )}
    </>
  );
}

export function Workshop({ game }: { game: Game }) {
  const id = game.races.workshopOpen!;
  const shop = WORKSHOPS.find((w) => w.id === id)!;
  const lvl = raceLevel(game.save.raceXp).level;
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 p-2 text-white">
      <div className="fz-panel flex h-full max-h-[460px] w-full max-w-lg flex-col">
        <header className="flex shrink-0 items-center justify-between bg-white px-3 py-2 text-black">
          <div>
            <div className="fz-title text-lg">{shop.name}</div>
            <div className="text-[11px] font-bold uppercase">Уровень гонщика {lvl} · {money(game.save.money)}</div>
          </div>
          <Act onClick={() => game.toggleWorkshop(null)}>Выехать</Act>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-1 p-2">
          {TUNES.filter((t) => t.shop === id).map((t) => {
            const own = game.save.tune.includes(t.id);
            const locked = lvl < t.level;
            return (
              <div key={t.id} className="flex min-h-0 flex-1 items-center gap-2 border border-white/10 px-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-bold uppercase">{t.name}</span>
                  <span className="block truncate text-[11px] text-neutral-400">{t.desc}</span>
                </span>
                <Act className="w-32 shrink-0 !py-1" disabled={own || locked || game.save.money < t.price} onClick={() => game.races.buyTune(t.id)}>
                  {own ? "Стоит" : locked ? `с ${t.level} ур.` : money(t.price)}
                </Act>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

