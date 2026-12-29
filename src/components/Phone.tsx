import { useRef, useState } from "react";
import {
  CARS, DRIVER_DAILY, LICENSE_DAILY, PAX, UPGRADES, WEATHER, driverIncome, hireCost, officeCost, officeSlots, timeInfo,
} from "../game/economy";
import type { Game, PhoneTab } from "../game/engine";
import MapView from "./MapView";
import { Btn, Icon, Stars, clock, money } from "./ui";

const TABS: { id: PhoneTab; label: string }[] = [
  { id: "orders", label: "Заказы" },
  { id: "nav", label: "Маршрут" },
  { id: "radio", label: "Радио" },
  { id: "biz", label: "Гараж" },
];

const label = "text-[9px] font-semibold uppercase tracking-[.14em] text-slate-500";
const card = "rounded-lg bg-white/[.04] ring-1 ring-inset ring-white/[.07]";

function OrdersApp({ game }: { game: Game }) {
  const { ride, result, orders } = game;
  if (result)
    return (
      <div className="flex h-full flex-col items-center gap-1.5 overflow-y-auto p-3 text-center">
        <div className={label}>Поездка завершена · {result.name}</div>
        <div className="text-2xl leading-none"><Stars n={result.stars} /></div>
        <div className="text-xl font-bold tabular-nums">
          {money(result.fare)}
          {result.tip > 0 && <span className="text-emerald-300"> +{money(result.tip)}</span>}
        </div>
        <div className="line-clamp-2 text-[11px] text-slate-400">«{result.comment}»</div>
        {result.log.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1">
            {result.log.map((l) => (
              <span key={l.text} className="rounded bg-white/[.06] px-1.5 py-0.5 text-[10px] text-slate-300">
                {l.text}{l.count > 1 && ` ×${l.count}`}{l.total > 0 && <b className="text-rose-300"> −{l.total.toFixed(1)}</b>}
              </span>
            ))}
          </div>
        )}
        <Btn tone="accent" className="mt-auto w-full py-1.5" onClick={() => game.closeResult()}>Готово</Btn>
      </div>
    );

  if (ride) {
    const o = ride.order;
    const p = PAX[o.type];
    const toPick = ride.phase === "toPickup" || ride.phase === "boarding";
    const left = Math.ceil(o.eta - ride.elapsed);
    const status = ride.phase === "toPickup" ? "Подъезжайте к клиенту" : ride.phase === "boarding" ? "Посадка…" : ride.phase === "leaving" ? "Высадка…" : "Везём в точку B";
    return (
      <div className="flex h-full flex-col gap-1.5 p-2.5 text-[11px]">
        <div className="flex items-center justify-between">
          <div>
            <div className={label}>{status}</div>
            <div className="text-sm font-bold">{o.name} <span className="text-[11px] font-normal text-slate-400">· {p.label}</span></div>
          </div>
          <div className="text-right">
            <div className={label}>Тариф</div>
            <div className="text-sm font-bold tabular-nums text-amber-300">{money(o.fare)}</div>
          </div>
        </div>
        <div className={`${card} space-y-1 p-2`}>
          <div className={`flex items-center gap-2 ${toPick ? "" : "opacity-40"}`}><i className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" /><span className="truncate">{o.pickup.name}</span></div>
          <div className={`flex items-center gap-2 ${toPick ? "opacity-60" : ""}`}><i className="h-2 w-2 shrink-0 rounded-sm bg-rose-400" /><span className="truncate">{o.dropoff.name}</span></div>
        </div>
        {!toPick && (
          <div className="flex justify-between">
            <span>Оценка <b className="text-amber-300">★ {ride.score.toFixed(1)}</b></span>
            <span className={`tabular-nums ${left < 0 ? "text-rose-300" : "text-slate-400"}`}>{left < 0 ? `опоздание ${-left} с` : `в запасе ${left} с`}</span>
          </div>
        )}
        {toPick && <div className="text-slate-500">Оценка начнёт считаться, когда клиент сядет.</div>}
        <div className="mt-auto flex gap-1.5">
          {ride.phase !== "leaving" && <Btn tone="bad" onClick={() => game.cancelRide()}>Отменить</Btn>}
          <Btn className="flex-1" onClick={() => game.setTab("nav")}>Открыть маршрут</Btn>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-1.5 overflow-y-auto p-2">
      <div className="flex items-center justify-between">
        <span className={label}>{timeInfo(game.hour).label} ×{timeInfo(game.hour).mult} · {WEATHER[game.weather].label} ×{WEATHER[game.weather].price}</span>
        <Btn tone={game.online ? "good" : "ghost"} onClick={() => game.toggleOnline()}>{game.online ? "● На линии" : "Офлайн"}</Btn>
      </div>
      {orders.length === 0 && <div className="m-auto text-xs text-slate-500">{game.online ? "Ищем заказы поблизости…" : "Выйдите на линию"}</div>}
      {orders.map((o, i) => (
        <div key={o.id} className={`${card} shrink-0 p-2`} title={o.breakdown.map((b) => `${b.label}: ${b.value}`).join("\n")}>
          <div className="flex items-baseline justify-between gap-2">
            <b className="truncate text-[12px]">{o.name} <span className="font-normal text-slate-400">· {PAX[o.type].label}</span></b>
            <b className="text-sm tabular-nums text-amber-300">{money(o.fare)}</b>
          </div>
          <div className="truncate text-[10px] text-slate-400">{o.pickup.name} → {o.dropoff.name}</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-[9px] text-slate-500">{Math.round(o.distance)} м · {o.breakdown.slice(1).filter((b) => b.value !== "×1.00").map((b) => `${b.label} ${b.value}`).join(" · ")}</span>
            <div className="flex shrink-0 gap-1">
              <Btn onClick={() => game.declineOrder(o.id)}>✕</Btn>
              <Btn tone="accent" onClick={() => game.acceptOrder(o.id)}>Принять{i === 0 ? " ⏎" : ""}</Btn>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

const MANEUVER = { left: "Налево", right: "Направо", straight: "Прямо", uturn: "Разворот", arrive: "Прибытие" };

function NavApp({ game }: { game: Game }) {
  const [overview, setOverview] = useState(false);
  const t = game.target;
  const m = game.maneuver;
  const r = game.ride;
  const dist = game.route?.length ?? 0;
  const eta = Math.max(1, Math.round(dist / 10));
  const dm = m ? Math.max(0, Math.round(m.dist / 5) * 5) : 0;
  return (
    <div className="relative h-full overflow-hidden">
      <MapView game={game} overview={overview} />
      {t && m && (
        <div className="absolute left-1.5 top-1.5 flex max-w-[78%] items-stretch overflow-hidden rounded-lg bg-[#10131a]/95 shadow-lg ring-1 ring-white/10">
          <div className="flex w-11 items-center justify-center bg-blue-500 text-white"><Icon name={m.kind} size={26} /></div>
          <div className="min-w-0 px-2 py-1">
            <div className="text-base font-bold leading-tight tabular-nums">{dm} <span className="text-[10px] font-medium text-slate-400">м</span></div>
            <div className="truncate text-[10px] text-slate-400">{MANEUVER[m.kind]} · {m.street}</div>
          </div>
        </div>
      )}
      <div className="absolute right-1.5 top-1.5 flex flex-col gap-1">
        {[
          { icon: overview ? "nav" : "layers", on: overview, act: () => setOverview(!overview), title: "Вид карты" },
          { icon: "fuel", on: game.navStation, act: () => game.toggleStationNav(), title: "Маршрут на АЗС" },
        ].map((b) => (
          <button key={b.title} title={b.title} onClick={(e) => { b.act(); e.currentTarget.blur(); }}
            className={`flex h-7 w-7 items-center justify-center rounded-md ring-1 ring-white/10 ${b.on ? "bg-amber-400 text-[#14161b]" : "bg-[#10131a]/90 text-slate-200"}`}>
            <Icon name={b.icon} size={15} />
          </button>
        ))}
      </div>
      <div className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-2 rounded-lg bg-[#10131a]/95 px-2.5 py-1 ring-1 ring-white/10">
        {t ? (
          <>
            <div className="text-sm font-bold tabular-nums text-emerald-300">{eta < 60 ? `${eta} с` : `${Math.floor(eta / 60)}:${String(eta % 60).padStart(2, "0")}`}</div>
            <div className="text-[10px] tabular-nums text-slate-400">{Math.round(dist)} м</div>
            <div className="min-w-0 flex-1 truncate text-right text-[10px] text-slate-300">{t.name}</div>
          </>
        ) : (
          <div className="flex-1 text-[10px] text-slate-400">Маршрут не задан · примите заказ</div>
        )}
        {r?.phase === "riding" && <div className="text-[11px] font-bold text-amber-300">★{r.score.toFixed(1)}</div>}
      </div>
    </div>
  );
}

function RadioApp({ game }: { game: Game }) {
  const a = game.audio;
  const file = useRef<HTMLInputElement>(null);
  const act = (fn: () => void) => () => { fn(); game.emit(); };
  const st = a.stations[a.station];
  return (
    <div className="flex h-full flex-col gap-2 p-2.5">
      <div className={`${card} flex items-center gap-3 p-2.5`}>
        <button onClick={act(() => a.toggle())} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[#14161b]">
          <Icon name={a.playing ? "pause" : "play"} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5"><span className="text-sm font-bold">{st?.name}</span><span className="text-[10px] tabular-nums text-slate-500">{st?.freq} FM</span></div>
          <div className="truncate text-[10px] text-slate-400">{a.playing ? a.nowPlaying : "выключено"}</div>
        </div>
        {a.playing && (
          <div className="flex h-5 items-end gap-0.5">
            {[9, 18, 12, 16].map((h, i) => <span key={i} className="w-0.5 animate-pulse bg-amber-400" style={{ height: h, animationDelay: `${i * 0.2}s` }} />)}
          </div>
        )}
        {a.hasTracks && <Btn onClick={act(() => a.nextTrack())}><Icon name="next" size={14} /></Btn>}
      </div>
      <div className="grid grid-cols-3 gap-1">
        {a.stations.map((s, i) => (
          <Btn key={s.name} tone={i === a.station ? "accent" : "ghost"} onClick={act(() => a.tune(i))}>{s.name}</Btn>
        ))}
      </div>
      <div className="mt-auto flex items-center gap-2">
        <span className={label}>Громкость</span>
        <input type="range" min={0} max={1} step={0.05} defaultValue={a.volume} onChange={(e) => a.setVolume(+e.target.value)} className="min-w-0 flex-1 accent-amber-400" />
        <Btn onClick={() => file.current?.click()}>+ MP3</Btn>
        <input ref={file} type="file" accept="audio/*" multiple hidden onChange={(e) => { if (e.target.files) a.addFiles(e.target.files); game.emit(); }} />
      </div>
    </div>
  );
}

function BizApp({ game }: { game: Game }) {
  const [page, setPage] = useState<"service" | "cars" | "tune" | "fleet" | "stats">("service");
  const s = game.save;
  const pages = [["service", "Сервис"], ["cars", "Авто"], ["tune", "Тюнинг"], ["fleet", "Парк"], ["stats", "Итоги"]] as const;
  const row = `${card} flex items-center justify-between gap-2 px-2 py-1.5`;
  return (
    <div className="flex h-full flex-col text-[11px]">
      <div className="flex gap-0.5 border-b border-white/[.07] px-2 pt-1">
        {pages.map(([id, name]) => (
          <button key={id} onClick={() => setPage(id)} className={`border-b-2 px-2 py-1 text-[10px] font-semibold ${page === id ? "border-amber-400 text-white" : "border-transparent text-slate-500"}`}>{name}</button>
        ))}
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {page === "service" && (
          <>
            {(["fuel", "repair"] as const).map((k) => (
              <div key={k} className={row}>
                <span>{k === "fuel" ? "Топливо" : "Состояние"} <b className="tabular-nums">{Math.round(k === "fuel" ? s.fuel : s.health)}%</b></span>
                <Btn tone="accent" disabled={game.serviceCost(k) <= 0} onClick={() => game.service(k)}>{k === "fuel" ? "Заправить" : "Починить"} · {money(game.serviceCost(k))}</Btn>
              </div>
            ))}
            <div className="text-[10px] text-slate-500">{game.atStation ? "Вы на АЗС — цены обычные." : "Вне АЗС выездной сервис вдвое дороже."}</div>
            {!game.atStation && <Btn className="w-full" onClick={() => { game.toggleStationNav(); game.setTab("nav"); }}>{game.navStation ? "Отменить маршрут на АЗС" : "Маршрут на АЗС"}</Btn>}
            {s.fuel <= 0 && <Btn tone="bad" className="w-full" onClick={() => game.emergencyFuel()}>Техпомощь: +25% топлива · 600 ₽</Btn>}
          </>
        )}
        {page === "cars" && CARS.map((c) => (
          <div key={c.id} className={row}>
            <div className="min-w-0">
              <b>{c.name}</b>
              <div className="truncate text-[9px] text-slate-500">{c.desc} · тариф ×{c.mult}</div>
            </div>
            <Btn tone={s.car === c.id ? "good" : "accent"} disabled={s.car === c.id} onClick={() => game.buyCar(c.id)}>
              {s.car === c.id ? "За рулём" : s.owned.includes(c.id) ? "Сесть" : money(c.price)}
            </Btn>
          </div>
        ))}
        {page === "tune" && UPGRADES.map((u) => {
          const lvl = s.upgrades[u.id];
          return (
            <div key={u.id} className={row}>
              <div className="min-w-0">
                <b>{u.name}</b> <span className="text-amber-400">{"▮".repeat(lvl)}<span className="text-white/15">{"▮".repeat(3 - lvl)}</span></span>
                <div className="truncate text-[9px] text-slate-500">{u.desc}</div>
              </div>
              <Btn tone="accent" disabled={lvl >= u.cost.length} onClick={() => game.buyUpgrade(u.id)}>{lvl >= u.cost.length ? "Макс." : money(u.cost[lvl])}</Btn>
            </div>
          );
        })}
        {page === "fleet" && (
          <>
            <div className={row}>
              <span>Офис {s.office + 1} ур. · мест {s.drivers.length}/{officeSlots[s.office]}</span>
              {s.office < officeCost.length - 1 && <Btn onClick={() => game.upgradeOffice()}>Расширить · {money(officeCost[s.office + 1])}</Btn>}
            </div>
            {s.drivers.map((d, i) => (
              <div key={d.name} className={row}>
                <span>{d.name} {"★".repeat(d.skill)} <span className="text-slate-500">{driverIncome(d)} ₽/ч</span></span>
                {d.skill < 5 && <Btn onClick={() => game.trainDriver(i)}>Обучить · {money(d.skill * 2000)}</Btn>}
              </div>
            ))}
            {s.drivers.length < officeSlots[s.office] && <Btn tone="accent" className="w-full py-1.5" onClick={() => game.hireDriver()}>Нанять водителя · {money(hireCost(s.drivers.length))}</Btn>}
            <div className="text-[10px] text-slate-500">Расходы в сутки: {money(LICENSE_DAILY + s.drivers.length * DRIVER_DAILY)}</div>
          </>
        )}
        {page === "stats" && (
          <div className="grid grid-cols-2 gap-1">
            {[
              ["День", s.day], ["Поездок", s.rides], ["Рейтинг", "★ " + game.rating.toFixed(2)], ["Чаевые", money(s.tips)],
              ["Автопарк принёс", money(s.drivers.reduce((a, d) => a + d.earned, 0))], ["Машин в гараже", s.owned.length],
            ].map(([k, v]) => (
              <div key={String(k)} className={`${card} p-2`}>
                <div className={label}>{k}</div>
                <div className="text-sm font-bold tabular-nums">{v}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Phone({ game }: { game: Game }) {
  const tab = game.phoneTab;
  return (
    <div className={`absolute left-1/2 top-1.5 z-20 w-[460px] max-w-[calc(100vw-12px)] [@media(max-height:560px)]:scale-[.72] origin-top -translate-x-1/2 transition-transform ${game.phoneBig ? "scale-[1.35] max-sm:scale-100" : ""}`}>
      <div className="rounded-[26px] bg-[#05060a] p-[5px] shadow-2xl ring-1 ring-white/15">
        <div className="flex h-[228px] overflow-hidden rounded-[21px] bg-[#10131a] text-slate-100">
          <nav className="flex w-14 shrink-0 flex-col items-stretch border-r border-white/[.07] py-1.5">
            {TABS.map((t) => (
              <button key={t.id} onClick={(e) => { game.setTab(t.id); e.currentTarget.blur(); }}
                className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 ${tab === t.id ? "text-amber-400" : "text-slate-500 hover:text-slate-300"}`}>
                {tab === t.id && <i className="absolute left-0 h-6 w-0.5 rounded-r bg-amber-400" />}
                <Icon name={t.id} />
                <span className="text-[8px] font-semibold">{t.label}</span>
                {t.id === "orders" && game.orders.length > 0 && !game.ride && <i className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />}
              </button>
            ))}
          </nav>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex items-center justify-between border-b border-white/[.07] px-2.5 py-1 text-[10px] tabular-nums text-slate-400">
              <span>{clock(game.save.minutes)} · день {game.save.day}</span>
              <span>{WEATHER[game.weather].icon} {WEATHER[game.weather].label}</span>
              <span className="text-amber-300">★ {game.rating.toFixed(1)}</span>
              <b className="text-[11px] text-slate-100">{money(game.save.money)}</b>
            </header>
            <div className="min-h-0 flex-1">
              {tab === "orders" && <OrdersApp game={game} />}
              {tab === "nav" && <NavApp game={game} />}
              {tab === "radio" && <RadioApp game={game} />}
              {tab === "biz" && <BizApp game={game} />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
