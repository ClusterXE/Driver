import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BUSINESS, CARS, DRIVER_DAILY, LICENSE_DAILY, OFFICE_ITEM, UPGRADES, driverIncome, hireCost, officeSlots, type ShopItem,
} from "../game/economy";
import type { Game } from "../game/engine";
import { mountPreview } from "../game/preview";
import { Btn, money } from "./ui";

function Preview({ kind, level = 1 }: { kind: string; level?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => mountPreview(ref.current!, kind, level), [kind, level]);
  return <canvas ref={ref} className="h-28 w-full rounded-xl bg-gradient-to-b from-sky-400/15 to-white/[.02] object-contain" />;
}

function Card({ kind, level, title, desc, children }: { kind: string; level?: number; title: string; desc: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-white/[.04] p-3 ring-1 ring-white/10">
      <Preview kind={kind} level={level} />
      <div>
        <div className="text-sm font-bold">{title}</div>
        <div className="text-[11px] leading-snug text-slate-400">{desc}</div>
      </div>
      {children}
    </div>
  );
}

function Buy({ game, cost, onClick, label = "Купить" }: { game: Game; cost: number; onClick: () => void; label?: string }) {
  const lack = cost - game.save.money;
  return (
    <Btn tone="accent" className="mt-auto w-full py-2" disabled={lack > 0} onClick={onClick}>
      {label} за {money(cost)}
      {lack > 0 && <span className="block text-[9px] font-medium">не хватает {money(lack)}</span>}
    </Btn>
  );
}

/** Карточка с тремя уровнями прокачки */
function LevelCard({ game, item, level, onBuy }: { game: Game; item: ShopItem<string>; level: number; onBuy: () => void }) {
  return (
    <Card kind={item.id} level={Math.min(3, level + 1)} title={`${item.icon} ${item.name}`} desc={item.desc}>
      <ul className="space-y-1">
        {item.levels.map((text, i) => (
          <li key={text} className={`flex gap-2 rounded-lg px-2 py-1 text-[10px] ${i < level ? "bg-emerald-400/15 text-emerald-200" : i === level ? "bg-white/[.06] text-slate-100 ring-1 ring-amber-400/60" : "text-slate-500"}`}>
            <b className="w-9 shrink-0">{i < level ? "✓ " : ""}{i + 1} лвл</b>
            <span className="flex-1">{text}</span>
            {i > level && <span className="tabular-nums">{money(item.cost[i])}</span>}
          </li>
        ))}
      </ul>
      {level >= 3 ? (
        <div className="mt-auto rounded-md py-2 text-center text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">Максимальный уровень</div>
      ) : (
        <Buy game={game} cost={item.cost[level]} onClick={onBuy} label={level ? "Улучшить" : "Купить"} />
      )}
    </Card>
  );
}

const PAGES = [["biz", "🏢 Бизнес"], ["tune", "🔧 Прокачка"], ["cars", "🚕 Машины"], ["fleet", "👥 Водители"]] as const;

export default function Shop({ game }: { game: Game }) {
  const [page, setPage] = useState<(typeof PAGES)[number][0]>("biz");
  const s = game.save;
  const slots = officeSlots[s.office];
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b0d12]/75 p-3 text-white backdrop-blur-sm">
      <div className="flex h-full max-h-[680px] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#10131a] ring-1 ring-white/10">
        <header className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3">
          {PAGES.map(([id, name]) => (
            <Btn key={id} tone={page === id ? "accent" : "ghost"} onClick={() => setPage(id)}>{name}</Btn>
          ))}
          <div className="ml-auto text-right">
            <b className="text-base tabular-nums text-amber-300">{money(s.money)}</b>
            <div className="text-[10px] text-slate-500">пассивно {money(game.passiveIncome + s.drivers.reduce((a, d) => a + driverIncome(d), 0))}/ч</div>
          </div>
          <Btn onClick={() => game.setShop(false)}>✕ Закрыть (B)</Btn>
        </header>
        <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-3">
          {page === "biz" && (
            <>
              <LevelCard game={game} item={OFFICE_ITEM} level={s.office + 1} onBuy={() => game.upgradeOffice()} />
              {BUSINESS.map((b) => <LevelCard key={b.id} game={game} item={b} level={s.business[b.id]} onBuy={() => game.buyBusiness(b.id)} />)}
            </>
          )}
          {page === "tune" && UPGRADES.map((u) => <LevelCard key={u.id} game={game} item={u} level={s.upgrades[u.id]} onBuy={() => game.buyUpgrade(u.id)} />)}
          {page === "cars" &&
            CARS.map((c) => (
              <Card key={c.id} kind={c.id} title={c.name} desc={c.desc}>
                <div className="grid grid-cols-3 gap-1 text-center text-[10px] text-slate-400">
                  <span>тариф<br /><b className="text-amber-300">×{c.mult}</b></span>
                  <span>скорость<br /><b className="text-slate-100">{Math.round(c.maxSpeed * 3.6)} км/ч</b></span>
                  <span>комфорт<br /><b className="text-slate-100">{Math.round(c.comfort * 100)}%</b></span>
                </div>
                {s.owned.includes(c.id) ? (
                  <Btn tone="good" className="mt-auto w-full py-2" disabled={s.car === c.id} onClick={() => game.buyCar(c.id)}>{s.car === c.id ? "✓ Вы за рулём" : "Пересесть"}</Btn>
                ) : (
                  <Buy game={game} cost={c.price} onClick={() => game.buyCar(c.id)} />
                )}
              </Card>
            ))}
          {page === "fleet" && (
            <>
              {s.drivers.map((d, i) => (
                <Card key={d.name} kind="driver" title={`${d.name} ${"★".repeat(d.skill)}`} desc={`Приносит ${driverIncome(d)} ₽/ч · всего ${money(d.earned)}`}>
                  {d.skill < 5 ? <Buy game={game} cost={d.skill * 2000} onClick={() => game.trainDriver(i)} label="Обучить" /> : <div className="mt-auto text-center text-[11px] text-emerald-300">Мастер своего дела</div>}
                </Card>
              ))}
              {s.drivers.length < slots ? (
                <Card kind="driver" title="Новый водитель" desc={`Свободных мест: ${slots - s.drivers.length}. Зарплата ${money(DRIVER_DAILY)} в сутки.`}>
                  <Buy game={game} cost={hireCost(s.drivers.length)} onClick={() => game.hireDriver()} label="Нанять" />
                </Card>
              ) : (
                <Card kind="office" level={Math.min(3, s.office + 2)} title="Мест нет" desc="Расширьте офис на вкладке «Бизнес».">
                  <Btn className="mt-auto w-full py-2" onClick={() => setPage("biz")}>К офису</Btn>
                </Card>
              )}
              <div className="col-span-full text-[11px] text-slate-500">Расходы в сутки: {money(LICENSE_DAILY + s.drivers.length * DRIVER_DAILY)} (лицензия и зарплаты)</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
