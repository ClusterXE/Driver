import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BUSINESS, DRIVER_DAILY, LICENSE_DAILY, OFFICE_ITEM, UPGRADES, driverIncome, hireCost, officeSlots, type ShopItem,
} from "../game/economy";
import type { Game } from "../game/engine";
import { mountPreview } from "../game/preview";
import { tierLevel } from "../game/progress";
import { Btn, money } from "./ui";

function Preview({ kind, level = 1 }: { kind: string; level?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => mountPreview(ref.current!, kind, level), [kind, level]);
  return <canvas ref={ref} className="h-32 w-full shrink-0 rounded-xl bg-[radial-gradient(ellipse_at_50%_85%,rgba(251,191,36,.18),rgba(56,189,248,.08)_55%,transparent)] object-contain" />;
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

/** Карточка прокачки: 3D-объект, описание, что даёт каждый уровень и кнопка покупки */
function LevelCard({ game, item, level, onBuy, income }: { game: Game; item: ShopItem<string>; level: number; onBuy: () => void; income?: number[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const sel = picked ?? Math.min(2, level);
  const need = tierLevel(level + 1);
  const locked = level < 3 && game.save.level < need;
  const gain = income && level < 3 ? income[level + 1] - income[level] : 0;
  return (
    <Card kind={item.id} level={sel + 1} title={`${item.icon} ${item.name}`} desc={item.desc}>
      <ol className="space-y-1">
        {[0, 1, 2].map((i) => (
          <li key={i}>
            <button onClick={(e) => { setPicked(i); e.currentTarget.blur(); }}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[11px] ring-1 transition ${sel === i ? "ring-amber-400" : "ring-transparent"} ${i < level ? "bg-emerald-400/15 text-emerald-200" : i === level ? "bg-white/[.09] text-slate-100" : "bg-white/[.03] text-slate-500"}`}>
              <b className="w-9 shrink-0">{i < level ? "✓ " : ""}{i + 1} лвл</b>
              <span className="min-w-0 flex-1 leading-tight">{item.levels[i]}</span>
              {i >= level && <span className="shrink-0 tabular-nums text-amber-300/80">{money(item.cost[i])}</span>}
            </button>
          </li>
        ))}
      </ol>
      {gain > 0 && <div className="text-[10px] text-slate-400">Окупится за {Math.ceil(item.cost[level] / gain)} игровых часов</div>}
      {level >= 3 ? (
        <div className="mt-auto rounded-md py-2 text-center text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">Максимальный уровень</div>
      ) : locked ? (
        <div className="mt-auto rounded-md py-2 text-center text-[11px] text-slate-400 ring-1 ring-white/10">🔒 нужен {need} уровень таксиста</div>
      ) : (
        <Buy game={game} cost={item.cost[level]} onClick={() => { setPicked(null); onBuy(); }} label={`Купить ${level + 1} лвл`} />
      )}
    </Card>
  );
}

function Rank({ game }: { game: Game }) {
  const r = game.rank;
  return (
    <div className="flex items-center gap-3 border-b border-white/10 bg-white/[.02] px-4 py-2 text-[11px]">
      <b className="whitespace-nowrap">Таксопарк {r.level} ур. · {r.title}</b>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-amber-400" style={{ width: `${r.progress * 100}%` }} /></div>
      <span className="whitespace-nowrap text-slate-400">{r.next ? `${r.xp}/${r.next} опыта` : "максимум"} · тариф +{Math.round((r.bonus - 1) * 100)}%</span>
    </div>
  );
}

const PAGES = [["biz", "🏢 Бизнес"], ["tune", "🔧 Прокачка"], ["fleet", "👥 Водители"]] as const;

/** сколько денег уже вложено в дело */
const invested = (game: Game) =>
  [...BUSINESS.map((b) => b.cost.slice(0, game.save.business[b.id])), ...UPGRADES.map((u) => u.cost.slice(0, game.save.upgrades[u.id]))]
    .flat()
    .reduce((a, c) => a + c, 0);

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
            <div className="text-[10px] text-slate-500">пассивно {money(game.passiveIncome + s.drivers.reduce((a, d) => a + driverIncome(d), 0))}/ч · вложено {money(invested(game))}</div>
          </div>
          <Btn onClick={() => { game.setShop(false); game.toggleGarageNav(); }}>🚗 Машины — в гараже</Btn>
          <Btn onClick={() => game.setShop(false)}>✕ Закрыть (B)</Btn>
        </header>
        <Rank game={game} />
        <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-3">
          {page === "biz" && (
            <>
              <LevelCard game={game} item={OFFICE_ITEM} level={s.office + 1} onBuy={() => game.upgradeOffice()} />
              {BUSINESS.map((b) => <LevelCard key={b.id} game={game} item={b} income={b.income} level={s.business[b.id]} onBuy={() => game.buyBusiness(b.id)} />)}
            </>
          )}
          {page === "tune" && UPGRADES.map((u) => <LevelCard key={u.id} game={game} item={u} level={s.upgrades[u.id]} onBuy={() => game.buyUpgrade(u.id)} />)}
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
