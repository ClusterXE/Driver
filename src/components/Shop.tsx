import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BUSINESS, DRIVER_DAILY, LICENSE_DAILY, OFFICE_ITEM, SYNERGIES, UPGRADES, driverIncome, hireCost, officeSlots, promoCost, synergyOn, type ShopItem,
} from "../game/economy";
import type { Game } from "../game/engine";
import { mountPreview } from "../game/preview";
import { tierLevel } from "../game/progress";
import { CONTRACTS, DISTRICTS, contractReward } from "../game/tycoon";
import { Btn, money } from "./ui";
import { Scroll } from "./Scroll";

function Preview({ kind, level = 1 }: { kind: string; level?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => mountPreview(ref.current!, kind, level), [kind, level]);
  return <canvas ref={ref} className="h-28 w-full shrink-0 bg-[radial-gradient(ellipse_at_50%_90%,rgba(74,74,74,.28),rgba(165,165,165,.08)_55%,transparent)] object-contain" />;
}

function Card({ kind, level, title, desc, tag, children }: { kind: string; level?: number; title: string; desc: string; tag?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl bg-[#1b1b1b] ring-1 ring-white/10 transition hover:ring-white/30">
      <div className="relative">
        <Preview kind={kind} level={level} />
        {tag && <span className="absolute left-2 top-2 -skew-x-12 bg-white px-2 py-0.5 text-[11px] font-black italic text-[#131313]">{tag}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div>
          <div className="text-[15px] font-black uppercase italic leading-tight">{title}</div>
          <div className="mt-0.5 text-[12px] leading-snug text-slate-300">{desc}</div>
        </div>
        {children}
      </div>
    </div>
  );
}

function Buy({ game, cost, onClick, label = "Купить" }: { game: Game; cost: number; onClick: () => void; label?: string }) {
  return (
    <button disabled={game.save.money < cost} onClick={(e) => { onClick(); e.currentTarget.blur(); }}
      className="mt-auto flex w-full items-center justify-between rounded-md bg-accent-500 px-3 py-2.5 text-[13px] font-black uppercase italic text-black transition hover:bg-neutral-300 active:scale-[.98] disabled:bg-white/10 disabled:text-slate-400">
      <span>{label}</span>
      <span className="tabular-nums">за {money(cost)}</span>
    </button>
  );
}

const Note = ({ children, tone = "text-slate-300" }: { children: ReactNode; tone?: string }) => (
  <div className={`mt-auto rounded-md py-2.5 text-center text-[13px] font-bold uppercase italic ring-1 ring-white/15 ${tone}`}>{children}</div>
);

/** карточка прокачки: 3D-объект, описание, три уровня и кнопка покупки */
function LevelCard({ game, item, level, onBuy }: { game: Game; item: ShopItem<string>; level: number; onBuy: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const sel = picked ?? Math.min(2, level);
  const need = tierLevel(level + 1);
  const locked = level < 3 && game.save.level < need;
  return (
    <Card kind={item.id} level={sel + 1} title={item.name} desc={item.desc} tag={level ? `${level} LVL` : undefined}>
      <div className="grid grid-cols-3 gap-1">
        {[0, 1, 2].map((i) => (
          <button key={i} onClick={(e) => { setPicked(i); e.currentTarget.blur(); }}
            className={`flex flex-col rounded-md border-t-4 px-1.5 py-1 text-left transition ${i < level ? "border-emerald-400 bg-emerald-400/10" : i === level ? "border-accent-500 bg-white/[.08]" : "border-white/15 bg-white/[.03] text-slate-400"} ${sel === i ? "ring-1 ring-white" : ""}`}>
            <b className="text-[12px] italic">{i + 1} LVL</b>
            <span className="text-[11px] leading-tight">{item.levels[i]}</span>
            <span className="mt-auto pt-1 text-[11px] font-bold tabular-nums">{i < level ? "Куплено" : money(item.cost[i])}</span>
          </button>
        ))}
      </div>
      {level >= 3 ? (
        <Note tone="text-emerald-300">Максимум</Note>
      ) : locked ? (
        <Note>с {need} уровня</Note>
      ) : (
        <Buy game={game} cost={item.cost[level]} onClick={() => { setPicked(null); onBuy(); }} label={`Купить ${level + 1} lvl`} />
      )}
    </Card>
  );
}

const PAGES = [["biz", "Бизнес"], ["tune", "Прокачка"], ["district", "Районы"], ["contract", "Контракты"], ["fleet", "Водители"], ["combo", "Связки"]] as const;
const FILTERS = [["all", "Все"], ["can", "Могу купить"], ["own", "Мои"]] as const;

export default function Shop({ game }: { game: Game }) {
  const [page, setPage] = useState<(typeof PAGES)[number][0]>("biz");
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const s = game.save;
  const slots = officeSlots[s.office];
  const show = (lvl: number, cost: number[]) =>
    filter === "all" || (filter === "own" ? lvl > 0 : lvl < 3 && cost[lvl] <= s.money && s.level >= tierLevel(lvl + 1));
  const promo = promoCost(s.level);
  const income = game.passiveIncome + s.drivers.reduce((a, d) => a + driverIncome(d), 0);
  const r = game.rank;
  const cards: ReactNode[] = [];
  if (page === "biz") {
    if (filter !== "can") cards.push(<LevelCard key="office" game={game} item={OFFICE_ITEM} level={s.office + 1} onBuy={() => game.upgradeOffice()} />);
    cards.push(...BUSINESS.filter((b) => show(s.business[b.id], b.cost)).map((b) => <LevelCard key={b.id} game={game} item={b} level={s.business[b.id]} onBuy={() => game.buyBusiness(b.id)} />));
  }
  if (page === "tune") cards.push(...UPGRADES.filter((u) => show(s.upgrades[u.id], u.cost)).map((u) => <LevelCard key={u.id} game={game} item={u} level={s.upgrades[u.id]} onBuy={() => game.buyUpgrade(u.id)} />));
  if (page === "district") cards.push(...DISTRICTS.filter((d) => show(s.districts[d.id] ?? 0, d.cost)).map((d) => <LevelCard key={d.id} game={game} item={d} level={s.districts[d.id] ?? 0} onBuy={() => game.buyDistrict(d.id)} />));
  if (page === "contract") cards.push(...s.contracts.map((active) => {
          const def = CONTRACTS.find((q) => q.id === active.id)!;
          const done = Math.max(0, Math.min(def.goal, Math.floor(def.stat(s) - active.from)));
          return (
            <Card key={def.id} kind={def.model} level={2} title={def.name} desc={def.desc} tag={`контракт`}>
              <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-accent-500" style={{ width: `${(done / def.goal) * 100}%` }} /></div>
              <div className="flex justify-between text-[13px] font-bold"><span>{done} / {def.goal}</span><span className="text-emerald-300">+{money(contractReward(s, def))}</span></div>
              {done >= def.goal ? (
                <button onClick={() => game.claimContract(def.id)} className="mt-auto w-full rounded-md bg-emerald-500 py-2.5 text-[13px] font-black uppercase italic text-white hover:bg-emerald-400">Получить награду</button>
              ) : <Note>В работе</Note>}
            </Card>
          );
        }));
  if (page === "combo") cards.push(...SYNERGIES.map((syn) => {
          const on = synergyOn(s.business, syn);
          const first = Object.keys(syn.need)[0];
          return (
            <Card key={syn.id} kind={first} level={3} title={syn.name} desc={syn.desc} tag={on ? "Активна" : undefined}>
              <ul className="space-y-1 text-[12px]">
                {Object.entries(syn.need).map(([id, lvl]) => {
                  const b = BUSINESS.find((q) => q.id === id)!;
                  const ok = s.business[b.id] >= lvl;
                  return <li key={id} className={ok ? "text-emerald-300" : "text-slate-400"}>{ok ? "Есть: " : "Нужно: "}{b.name} — {lvl} lvl</li>;
                })}
              </ul>
              {!on && <Btn className="mt-auto py-2" onClick={() => setPage("biz")}>К бизнесам</Btn>}
            </Card>
          );
        }));
  if (page === "fleet") {
    cards.push(...s.drivers.map((d, i) => (
              <Card key={d.name} kind="driver" title={d.name} desc={`навык ${d.skill}/5 · ${driverIncome(d)} ₽/ч · принёс ${money(d.earned)}`} tag={`${d.skill} LVL`}>
                {d.skill < 5 ? <Buy game={game} cost={d.skill * 2000} onClick={() => game.trainDriver(i)} label="Обучить" /> : <Note tone="text-emerald-300">Мастер</Note>}
              </Card>
            )));
    cards.push(s.drivers.length < slots ? (
              <Card key="more" kind="driver" title="Новый водитель" desc={`Свободно мест: ${slots - s.drivers.length}. Расходы в сутки: ${money(LICENSE_DAILY + (s.drivers.length + 1) * DRIVER_DAILY)}.`}>
                <Buy game={game} cost={hireCost(s.drivers.length)} onClick={() => game.hireDriver()} label="Нанять" />
              </Card>
            ) : (
              <Card key="more" kind="office" level={Math.min(3, s.office + 2)} title="Мест нет" desc="Расширьте офис на вкладке «Бизнес».">
                <Btn className="mt-auto w-full py-2" onClick={() => setPage("biz")}>К офису</Btn>
              </Card>
            ));
  }
  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-[linear-gradient(115deg,#0d0d0d_55%,#131313)] text-white">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 pt-3 sm:px-8">
        <div className="text-2xl font-black uppercase italic">Империя</div>
        <div className="text-[13px]"><b className="italic">{r.title}</b> · тариф +{Math.round((r.bonus - 1) * 100)}%</div>
        <div className="ml-auto flex items-center gap-4">
          <b className="text-lg italic tabular-nums">{money(s.money)}</b>
          <b className="text-[13px] tabular-nums text-emerald-300">+{money(income)}/ч</b>
          <Btn className="!px-3 !py-2" onClick={() => game.setShop(false)}>Закрыть</Btn>
        </div>
      </header>
      <nav className="mt-2 flex flex-wrap gap-1 border-b border-white/10 px-4 sm:px-8">
        {PAGES.map(([id, name]) => (
          <button key={id} onClick={(e) => { setPage(id); e.currentTarget.blur(); }}
            className={`whitespace-nowrap border-b-4 px-3 py-2 text-[13px] font-black uppercase italic ${page === id ? "border-accent-500 text-white" : "border-transparent text-slate-400 hover:text-white"}`}>{name}</button>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-1 px-4 py-2 sm:px-8">
        {(page === "biz" || page === "tune" || page === "district") && FILTERS.map(([id, name]) => <Btn key={id} tone={filter === id ? "accent" : "ghost"} onClick={() => setFilter(id)}>{name}</Btn>)}
        <div className="ml-auto flex items-center gap-2 text-[12px]">
          {s.promo > 0 ? <b className="text-emerald-300">Акция: ещё {Math.ceil(s.promo / 60)} ч</b> : <Btn disabled={s.money < promo} onClick={() => game.startPromo()}>Акция за {money(promo)}</Btn>}
        </div>
      </div>
      <Scroll className="min-h-0 flex-1 px-4 pb-3 sm:px-8" resetKey={page + filter}>
        <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 270px), 1fr))" }}>{cards}</div>
      </Scroll>
    </div>
  );
}
