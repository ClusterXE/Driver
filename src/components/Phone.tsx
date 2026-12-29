import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CARS, DRIVER_DAILY, LICENSE_DAILY, PAX, UPGRADES, WEATHER, driverIncome, hireCost, officeCost, officeSlots, timeInfo,
} from "../game/economy";
import type { Game } from "../game/engine";
import MapView from "./MapView";

type Tab = "orders" | "nav" | "radio" | "biz";
const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: "orders", icon: "🚕", label: "Заказы" },
  { id: "nav", icon: "🧭", label: "Навигатор" },
  { id: "radio", icon: "📻", label: "Радио" },
  { id: "biz", icon: "💼", label: "Бизнес" },
];

const money = (v: number) => Math.round(v).toLocaleString("ru-RU") + " ₽";
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;

function Btn({ onClick, children, tone = "dark", disabled, className = "" }: {
  onClick: () => void; children: ReactNode; tone?: "dark" | "yellow" | "green" | "red"; disabled?: boolean; className?: string;
}) {
  const tones = {
    dark: "bg-slate-700 hover:bg-slate-600 text-white",
    yellow: "bg-amber-400 hover:bg-amber-300 text-slate-900",
    green: "bg-emerald-500 hover:bg-emerald-400 text-white",
    red: "bg-rose-600/80 hover:bg-rose-500 text-white",
  };
  return (
    <button disabled={disabled} onClick={onClick} className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition active:scale-95 disabled:opacity-40 ${tones[tone]} ${className}`}>
      {children}
    </button>
  );
}

const Stars = ({ n }: { n: number }) => (
  <span className="text-amber-400">
    {"★".repeat(Math.round(n))}
    <span className="text-slate-600">{"★".repeat(5 - Math.round(n))}</span>
  </span>
);

function OrdersApp({ game, goNav }: { game: Game; goNav: () => void }) {
  const { ride, result, orders } = game;
  if (result)
    return (
      <div className="flex h-full flex-col gap-1 overflow-y-auto p-2 text-center">
        <div className="text-[11px] text-slate-400">Пассажир {result.name}: оценка поездки</div>
        <div className="text-2xl leading-none"><Stars n={result.stars} /></div>
        <div className="text-[11px] italic text-slate-300">«{result.comment}»</div>
        <div className="text-base font-black">
          {money(result.fare)}
          {result.tip > 0 ? <span className="text-emerald-400"> + {money(result.tip)} чаевые</span> : <span className="text-[11px] font-normal text-slate-500"> · без чаевых</span>}
        </div>
        {result.log.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1">
            {result.log.map((l) => (
              <span key={l.text} className="rounded bg-rose-500/15 px-1.5 text-[10px] text-rose-300">
                {l.text}{l.delta > 0 && ` −${l.delta.toFixed(1)}★`}
              </span>
            ))}
          </div>
        )}
        <Btn tone="yellow" className="mx-auto mt-auto px-6" onClick={() => game.closeResult()}>Дальше (Enter)</Btn>
      </div>
    );

  if (ride) {
    const o = ride.order;
    const p = PAX[o.type];
    const toPick = ride.phase === "toPickup" || ride.phase === "boarding";
    const left = Math.ceil(o.eta - ride.elapsed);
    return (
      <div className="flex h-full flex-col gap-1 p-2 text-[11px]">
        <div className="flex justify-between">
          <b className="text-sm">{p.icon} {o.name}</b>
          <span className="rounded bg-slate-700 px-1.5">{p.label}</span>
        </div>
        <div className="italic text-slate-400">«{p.note}»</div>
        <div className={toPick ? "text-emerald-300" : "text-slate-500"}>🅰 {o.pickup.name}</div>
        <div className={toPick ? "text-slate-500" : "text-rose-300"}>🅱 {o.dropoff.name}</div>
        <div className="flex justify-between">
          <span>Оценка сейчас: <b className="text-amber-400">★ {ride.score.toFixed(1)}</b></span>
          {ride.phase === "riding" && <span className={left < 0 ? "text-rose-400" : "text-slate-300"}>⏱ {left < 0 ? `опоздание ${-left} с` : `${left} с`}</span>}
        </div>
        <div className="font-bold text-emerald-400">{money(o.fare)} + чаевые?</div>
        <div className="mt-auto flex justify-between gap-1">
          <span className="self-center text-slate-400">
            {ride.phase === "toPickup" ? "Остановитесь у зелёного круга" : ride.phase === "boarding" ? "Посадка…" : ride.phase === "leaving" ? "Высадка…" : "Везите к точке Б"}
          </span>
          <div className="flex gap-1">
            {ride.phase !== "leaving" && <Btn tone="red" onClick={() => game.cancelRide()}>Отмена</Btn>}
            <Btn onClick={goNav}>Карта</Btn>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-1 overflow-y-auto p-1.5">
      <div className="flex items-center justify-between text-[10px] text-slate-400">
        <span>{timeInfo(game.hour).label} ×{timeInfo(game.hour).mult} · {WEATHER[game.weather].label} ×{WEATHER[game.weather].price}</span>
        <Btn tone={game.online ? "green" : "dark"} onClick={() => game.toggleOnline()}>{game.online ? "● На линии" : "○ Офлайн"}</Btn>
      </div>
      {orders.length === 0 && <div className="m-auto text-xs text-slate-500">{game.online ? "Ищем заказы поблизости…" : "Выйдите на линию"}</div>}
      {orders.map((o, i) => (
        <div key={o.id} className="rounded-lg bg-slate-800 p-1.5 text-[11px]" title={o.breakdown.map((b) => `${b.label}: ${b.value}`).join("\n")}>
          <div className="flex items-center justify-between">
            <b>{i + 1}. {PAX[o.type].icon} {o.name} <span className="font-normal text-slate-400">· {PAX[o.type].label}</span></b>
            <b className="text-sm text-emerald-400">{money(o.fare)}</b>
          </div>
          <div className="truncate text-slate-300">{o.pickup.name} → {o.dropoff.name}</div>
          <div className="truncate text-[9px] text-slate-500">{o.breakdown.filter((b) => b.value !== "×1.00").map((b) => `${b.label} ${b.value}`).join(" · ")}</div>
          <div className="mt-0.5 flex items-center justify-between">
            <span className="text-[10px] text-slate-500">{Math.round(o.distance)} м</span>
            <div className="flex gap-1">
              <Btn onClick={() => game.declineOrder(o.id)}>✕</Btn>
              <Btn tone="yellow" onClick={() => { game.acceptOrder(o.id); goNav(); }}>Принять{i === 0 ? " ⏎" : ""}</Btn>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function NavApp({ game }: { game: Game }) {
  const [overview, setOverview] = useState(false);
  const t = game.target;
  const r = game.ride;
  return (
    <div className="relative h-full">
      <MapView game={game} overview={overview} />
      <div className="absolute right-1 top-1 flex flex-col gap-1">
        <Btn onClick={() => setOverview(!overview)}>{overview ? "➤ Я" : "🗺"}</Btn>
        <Btn tone={game.navStation ? "red" : "dark"} onClick={() => game.toggleStationNav()}>⛽</Btn>
      </div>
      <div className="absolute inset-x-1 bottom-1 flex items-center justify-between rounded-lg bg-slate-900/90 px-2 py-1 text-[11px]">
        <span className="truncate">{t ? t.name : "Маршрут не задан"}</span>
        <span className="shrink-0 pl-2 font-bold">
          {t && <span className="text-sky-300">{Math.round(game.routeDist)} м</span>}
          {r?.phase === "riding" && <span className="pl-2 text-amber-400">★{r.score.toFixed(1)}</span>}
        </span>
      </div>
    </div>
  );
}

function RadioApp({ game }: { game: Game }) {
  const a = game.audio;
  const [, bump] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const act = (fn: () => void) => () => { fn(); bump((v) => v + 1); };
  return (
    <div className="flex h-full flex-col gap-1.5 p-2">
      <div className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-fuchsia-600 p-2">
        <button onClick={act(() => a.toggle())} className="h-9 w-9 shrink-0 rounded-full bg-white text-slate-900">{a.playing ? "⏸" : "▶"}</button>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-black">{a.stations[a.station]?.name} <span className="text-[10px] font-normal">{a.stations[a.station]?.freq}</span></div>
          <div className="truncate text-[10px] opacity-80">{a.playing ? a.nowPlaying : "выключено"}</div>
        </div>
        {a.playing && (
          <div className="flex h-6 items-end gap-0.5">
            {[0, 1, 2, 3].map((i) => <span key={i} className="w-1 animate-pulse rounded bg-white" style={{ height: 8 + ((i * 7) % 15), animationDelay: `${i * 0.2}s` }} />)}
          </div>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1">
        {a.stations.map((s, i) => (
          <Btn key={s.name} tone={i === a.station ? "yellow" : "dark"} onClick={act(() => a.tune(i))}>{s.name}</Btn>
        ))}
      </div>
      <div className="mt-auto flex items-center gap-2 text-[11px]">
        🔈
        <input type="range" min={0} max={1} step={0.05} defaultValue={a.volume} onChange={(e) => a.setVolume(+e.target.value)} className="flex-1 accent-amber-400" />
        <Btn onClick={() => file.current?.click()}>+ Мои MP3</Btn>
        {a.station === a.stations.length - 1 && a.stations[a.station].freq === "MP3" && <Btn onClick={act(() => a.nextTrack())}>⏭</Btn>}
        <input ref={file} type="file" accept="audio/*" multiple hidden onChange={(e) => { if (e.target.files) a.addFiles(e.target.files); bump((v) => v + 1); }} />
      </div>
    </div>
  );
}

function BizApp({ game }: { game: Game }) {
  const [page, setPage] = useState<"service" | "cars" | "tune" | "fleet" | "stats">("service");
  const s = game.save;
  const pages = [["service", "Сервис"], ["cars", "Авто"], ["tune", "Тюнинг"], ["fleet", "Парк"], ["stats", "Итоги"]] as const;
  const row = "flex items-center justify-between gap-2 rounded-lg bg-slate-800 px-2 py-1";
  return (
    <div className="flex h-full flex-col text-[11px]">
      <div className="flex gap-1 p-1">
        {pages.map(([id, label]) => (
          <Btn key={id} className="flex-1 !px-1" tone={page === id ? "yellow" : "dark"} onClick={() => setPage(id)}>{label}</Btn>
        ))}
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto px-1.5 pb-1.5">
        {page === "service" && (
          <>
            <div className="text-slate-400">{game.atStation ? "⛽ Вы на АЗС — обычные цены" : "Выездной сервис: цены ×2. На АЗС дешевле (кнопка ⛽ в навигаторе)."}</div>
            {(["fuel", "repair"] as const).map((k) => (
              <div key={k} className={row}>
                <span>{k === "fuel" ? `⛽ Топливо ${Math.round(s.fuel)}%` : `🔧 Состояние ${Math.round(s.health)}%`}</span>
                <Btn tone="green" disabled={game.serviceCost(k) <= 0} onClick={() => game.service(k)}>{k === "fuel" ? "Заправить" : "Починить"} · {money(game.serviceCost(k))}</Btn>
              </div>
            ))}
          </>
        )}
        {page === "cars" && CARS.map((c) => (
          <div key={c.id} className={row}>
            <div>
              <b>{c.name}</b> <span className="text-slate-500">×{c.mult}</span>
              <div className="text-[9px] text-slate-400">{c.desc} · {Math.round(c.maxSpeed * 3.6)} км/ч</div>
            </div>
            <Btn tone={s.car === c.id ? "green" : "yellow"} disabled={s.car === c.id} onClick={() => game.buyCar(c.id)}>
              {s.car === c.id ? "Выбрана" : s.owned.includes(c.id) ? "Сесть" : money(c.price)}
            </Btn>
          </div>
        ))}
        {page === "tune" && UPGRADES.map((u) => {
          const l = s.upgrades[u.id];
          return (
            <div key={u.id} className={row}>
              <div>
                <b>{u.icon} {u.name}</b> <span className="text-amber-400">{"●".repeat(l)}{"○".repeat(3 - l)}</span>
                <div className="text-[9px] text-slate-400">{u.desc}</div>
              </div>
              <Btn tone="yellow" disabled={l >= 3} onClick={() => game.buyUpgrade(u.id)}>{l >= 3 ? "Макс" : money(u.cost[l])}</Btn>
            </div>
          );
        })}
        {page === "fleet" && (
          <>
            <div className={row}>
              <span>🏢 Офис ур.{s.office + 1}: {s.drivers.length}/{officeSlots[s.office]} мест</span>
              {s.office < 2 && <Btn onClick={() => game.upgradeOffice()}>Расширить · {money(officeCost[s.office + 1])}</Btn>}
            </div>
            {s.drivers.map((d, i) => (
              <div key={i} className={row}>
                <div>
                  <b>🧑‍✈️ {d.name}</b> <span className="text-amber-400">{"★".repeat(d.skill)}</span>
                  <div className="text-[9px] text-slate-400">~{driverIncome(d)} ₽/час · принёс {money(d.earned)}</div>
                </div>
                {d.skill < 5 && <Btn onClick={() => game.trainDriver(i)}>Курсы · {money(d.skill * 2000)}</Btn>}
              </div>
            ))}
            {s.drivers.length < officeSlots[s.office] && (
              <Btn tone="green" className="w-full" onClick={() => game.hireDriver()}>+ Нанять водителя с машиной · {money(hireCost(s.drivers.length))}</Btn>
            )}
            <div className="text-[9px] text-slate-500">Расходы за сутки: лицензия {LICENSE_DAILY} ₽ + {DRIVER_DAILY} ₽ за каждого водителя</div>
          </>
        )}
        {page === "stats" && (
          <>
            <div className={row}><span>Рейтинг (20 поездок)</span><b className="text-amber-400">★ {game.rating.toFixed(2)}</b></div>
            <div className={row}><span>Поездок</span><b>{s.rides}</b></div>
            <div className={row}><span>Чаевых всего</span><b>{money(s.tips)}</b></div>
            <div className={row}><span>Прогноз погоды</span><b>{WEATHER[game.forecast].icon} {WEATHER[game.forecast].label}</b></div>
            <div className="rounded-lg bg-slate-800 p-2">
              <b>🏆 Цель: таксопарк мечты</b>
              <div>Водители {s.drivers.length}/5 · капитал {money(s.money)} / 100 000 ₽</div>
              <div className="mt-1 h-1.5 rounded bg-slate-700">
                <div className="h-full rounded bg-amber-400" style={{ width: `${Math.max(0, (Math.min(1, s.drivers.length / 5) + Math.min(1, s.money / 100000)) * 50)}%` }} />
              </div>
              {s.drivers.length >= 5 && s.money >= 100000 && <div className="pt-1 text-emerald-400">Цель достигнута! Вы — магнат такси 🎉</div>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function Phone({ game }: { game: Game }) {
  const [tab, setTab] = useState<Tab>("orders");
  const [big, setBig] = useState(false);
  const [vw, setVw] = useState(window.innerWidth);
  const resultShown = !!game.result;

  useEffect(() => { if (resultShown) setTab("orders"); }, [resultShown]);
  useEffect(() => {
    const resize = () => setVw(window.innerWidth);
    const key = (e: KeyboardEvent) => {
      const i = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code);
      if (i >= 0) setTab(TABS[i].id);
      if (e.code === "Tab") { e.preventDefault(); setBig((v) => !v); }
      if (e.code === "Enter" && !game.ride && !game.result && game.orders.length) setTab("nav");
    };
    window.addEventListener("resize", resize);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", key, true);
    };
  }, [game]);

  const scale = Math.min(big ? 1.45 : 1, (vw - 12) / 500);

  return (
    <div
      className="absolute left-1/2 top-2 z-20 origin-top select-none"
      style={{ transform: `translateX(-50%) scale(${scale})` }}
      onMouseDown={(e) => { if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault(); }}
    >
      <div className="relative h-[250px] w-[500px] rounded-[28px] border border-slate-600 bg-black p-[7px] shadow-2xl shadow-black/60">
        <div className="absolute left-[3px] top-1/2 h-14 w-[5px] -translate-y-1/2 rounded-full bg-slate-800" />
        <div className="flex h-full overflow-hidden rounded-[22px] bg-slate-900 pl-1.5 text-white">
          <nav className="flex w-12 flex-col items-center justify-center gap-1 border-r border-slate-800 pr-1">
            {TABS.map((t, i) => (
              <button key={t.id} title={`${t.label} (${i + 1})`} onClick={() => setTab(t.id)} className={`relative h-10 w-10 rounded-xl text-lg ${tab === t.id ? "bg-amber-400" : "bg-slate-800 hover:bg-slate-700"}`}>
                {t.icon}
                {t.id === "orders" && game.orders.length > 0 && <span className="absolute -right-1 -top-1 h-4 w-4 animate-bounce rounded-full bg-rose-500 text-[10px] font-bold leading-4">{game.orders.length}</span>}
              </button>
            ))}
          </nav>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-6 shrink-0 items-center justify-between px-2 pr-4 text-[11px] font-semibold">
              <span>{clock(game.save.minutes)} · День {game.save.day}</span>
              <span title={WEATHER[game.weather].label}>{game.weather === "clear" && (game.hour >= 21 || game.hour < 6) ? "🌙" : WEATHER[game.weather].icon}</span>
              <span className="text-amber-400">★ {game.rating.toFixed(1)}</span>
              <span className={game.save.money < 0 ? "text-rose-400" : "text-emerald-400"}>{money(game.save.money)}</span>
              <button onClick={() => setBig(!big)} title="Увеличить телефон (Tab)" className="text-slate-400">{big ? "⤡" : "⤢"}</button>
            </header>
            <main className="min-h-0 flex-1">
              {tab === "orders" && <OrdersApp game={game} goNav={() => setTab("nav")} />}
              {tab === "nav" && <NavApp game={game} />}
              {tab === "radio" && <RadioApp game={game} />}
              {tab === "biz" && <BizApp game={game} />}
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}
