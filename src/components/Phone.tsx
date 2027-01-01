import { PAX, WEATHER, timeInfo } from "../game/economy";
import { CHALLENGES, MEDALS, dailyOf } from "../game/challenges";
import type { Game, PhoneTab } from "../game/engine";
import { Btn, Stars, clock, money } from "./ui";
import { Scroll } from "./Scroll";
import StreetApp from "./StreetApp";

const TABS: { id: PhoneTab; label: string }[] = [
  { id: "orders", label: "Заказы" },
  { id: "quests", label: "События" },
  { id: "street", label: "Улица" },
];

const label = "text-[9px] font-semibold uppercase tracking-[.14em] text-slate-500";
const card = "border border-white/10 bg-white/[.04]";

function OrdersApp({ game }: { game: Game }) {
  const { ride, result, orders } = game;
  if (result)
    return (
      <div className="flex h-full flex-col items-center gap-1 p-2 text-center">
        <div className={label}>Поездка завершена · {result.name}</div>
        <div className="flex items-baseline gap-3 text-lg font-bold tabular-nums">
          <Stars n={result.stars} />
          <span>
          {money(result.fare)}
          {result.tip > 0 && <span className="text-emerald-300"> +{money(result.tip)}</span>}</span>
        </div>
        <div className="line-clamp-1 text-[11px] text-slate-400">«{result.comment}»</div>
        {result.log.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1">
            {result.log.map((l) => (
              <span key={l.text} className="rounded bg-white/[.06] px-1.5 py-0.5 text-[10px] text-slate-300">
                {l.text}{l.count > 1 && ` ×${l.count}`}{l.total > 0 && <b className="text-rose-300"> −{l.total.toFixed(1)}</b>}
              </span>
            ))}
          </div>
        )}
        <Btn tone="accent" className="sticky bottom-0 mt-auto w-full shrink-0" onClick={() => game.closeResult()}>Готово</Btn>
      </div>
    );

  if (ride) {
    const o = ride.order;
    const p = PAX[o.type];
    const toPick = ride.phase === "toPickup" || ride.phase === "boarding";
    const left = Math.ceil(o.eta - ride.elapsed);
    const status = ride.phase === "toPickup" ? "Подъезжайте к клиенту" : ride.phase === "boarding" ? "Посадка…" : ride.phase === "leaving" ? "Высадка…" : "Везём в точку B";
    return (
      <div className="flex h-full flex-col gap-1 p-2 text-[11px]">
        <div className="flex items-center justify-between">
          <div>
            <div className={label}>{status}</div>
            <div className="text-sm font-bold">{o.name} <span className="text-[11px] font-normal text-slate-400">· {p.label}</span></div>
          </div>
          <div className="text-right">
            <div className={label}>Тариф</div>
            <div className="text-sm font-bold tabular-nums text-accent-300">{money(o.fare)}</div>
          </div>
        </div>
        <div className={`${card} px-2 py-1`}>
          <div className={`flex items-center gap-2 ${toPick ? "" : "opacity-40"}`}><i className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" /><span className="truncate">{o.pickup.name}</span></div>
          <div className={`flex items-center gap-2 ${toPick ? "opacity-60" : ""}`}><i className="h-2 w-2 shrink-0 rounded-sm bg-rose-400" /><span className="truncate">{o.dropoff.name}</span></div>
        </div>
        {!toPick && (
          <div className="flex justify-between">
            <span>Оценка <b>{ride.score.toFixed(1)} из 5</b></span>
            <span className={`tabular-nums ${left < 0 ? "text-rose-300" : "text-slate-400"}`}>{left < 0 ? `опоздание ${-left} с` : `в запасе ${left} с`}</span>
          </div>
        )}
        <div className="sticky bottom-0 mt-auto flex shrink-0 gap-1.5 bg-[#0e0e0e] py-0.5">
          <Btn tone={game.save.autoAccept ? "good" : "ghost"} title="Следующий заказ примется сам" onClick={() => game.toggleAutoAccept()}>Авто {game.save.autoAccept ? "вкл" : "выкл"}</Btn>
          {ride.phase !== "leaving" && <Btn tone="bad" onClick={() => game.cancelRide()}>Отменить</Btn>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-1.5 p-2">
      <div className="flex items-center justify-between">
        <span className={`${label} min-w-0 truncate`}>Тариф ×{(timeInfo(game.hour).mult * WEATHER[game.weather].price).toFixed(2)}</span>
        <div className="flex shrink-0 gap-1">
          <Btn tone={game.save.autoAccept ? "accent" : "ghost"} title="Принимать самый выгодный заказ автоматически" onClick={() => game.toggleAutoAccept()}>Автоприём {game.save.autoAccept ? "вкл" : "выкл"}</Btn>
          <Btn tone={game.online ? "good" : "ghost"} onClick={() => game.toggleOnline()}>{game.online ? "На линии" : "Офлайн"}</Btn>
        </div>
      </div>
      {orders.length === 0 && <div className="m-auto text-xs text-slate-500">{game.online ? "Ищем заказы поблизости…" : "Выйдите на линию"}</div>}
      {orders.map((o, i) => (
        <div key={o.id} className={`${card} shrink-0 p-2`}>
          <div className="flex items-baseline justify-between gap-2">
            <b className="truncate text-[12px]">{o.name} <span className="font-normal text-slate-400">· {PAX[o.type].label}</span></b>
            <b className="text-sm tabular-nums text-accent-300">{money(o.fare)}</b>
          </div>
          <div className="truncate text-[10px] text-slate-400">{o.pickup.name} → {o.dropoff.name}</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-[11px] font-semibold text-slate-300">{Math.round(o.distance)} м</span>
            <div className="flex shrink-0 gap-1">
              <Btn onClick={() => game.declineOrder(o.id)}>Пропустить</Btn>
              <Btn tone="accent" onClick={() => game.acceptOrder(o.id)}>Принять{i === 0 && <span className="kbd-hint"> [Enter]</span>}</Btn>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function EventsApp({ game }: { game: Game }) {
  const m = game.mission;
  const sp = game.special;
  const s = game.save;
  if (sp || m)
    return (
      <div className="flex h-full flex-col gap-1 p-2 text-[11px]">
        <div className={label}>{sp ? sp.def.client : `${m!.def.client} · этап ${m!.i + 1} из ${m!.def.stages.length}`}</div>
        <div className="text-sm font-bold">{sp ? `${sp.def.title}` : `${m!.def.title}`}</div>
        <div className={`${card} px-2 py-1`}>{sp ? sp.objective : m!.def.stages[m!.i].goal}</div>
        <Btn tone="bad" className="mt-auto w-full shrink-0" onClick={() => (sp ? game.cancelSpecial() : game.cancelMission())}>Отменить задание</Btn>
      </div>
    );
  return (
    <div className="grid grid-cols-2 content-start gap-0.5 p-1 text-[10px]">
      {s.story && <div className={`${card} col-span-2 px-2 py-0.5 text-accent-200`}>Есть история для следующего пассажира</div>}
      <div className={`${label} col-span-2`}>Челленджи · медали {Object.values(s.medals).reduce((a, b) => a + b, 0)}/{CHALLENGES.length * 3}</div>
      {CHALLENGES.map((c) => {
        const daily = dailyOf(s.day) === c.id && s.dailyDone !== s.day;
        const medal = s.medals[c.id] ?? (c.id in s.records ? 1 : 0);
        return (
          <button key={c.id} onClick={(e) => { game.navChallenge(c.id); e.currentTarget.blur(); }} title={`${c.desc}. Нажмите — маршрут`}
            className={`${card} flex shrink-0 items-center gap-2 px-2 py-0.5 text-left ${game.navPoint?.name === c.title ? "!ring-sky-400" : ""}`}>
                        <span className="min-w-0 flex-1 truncate">{c.title}{daily && <b className="ml-1 text-rose-300">×2 дня</b>}</span>
            {medal > 0 && <span>{MEDALS[medal]} <span className="text-slate-400">{s.records[c.id]} с</span></span>}
            {medal < 3 && <span className="text-accent-300">{money(c.reward * (daily ? 2 : 1) * (medal ? 0.4 : 1))}</span>}
          </button>
        );
      })}
    </div>
  );
}

export default function Phone({ game }: { game: Game }) {
  const tab = game.phoneTab;
  const waiting = game.orders.length;
  const wrap = "absolute left-1/2 z-20 -translate-x-1/2 text-white";
  if (game.phoneMin)
    return (
      <div data-ui="phone" className={`${wrap} top-3 max-[960px]:top-[64px] [@media(max-height:560px)]:!top-1`}>
        <button onClick={(e) => { game.togglePhone(); e.currentTarget.blur(); }} title="Развернуть телефон (P)"
          className="flex items-center gap-3 border-[3px] border-black bg-[#161616] px-3 py-1 text-[11px] font-bold uppercase tabular-nums shadow-2xl">
          <span>{clock(game.save.minutes)}</span>
          <span>{game.ride ? `В поездке · ${game.ride.order.name}` : waiting ? `Заказов: ${waiting}` : "Телефон свёрнут"}</span>
          <span className="fz-chevron rotate-[135deg]" />
        </button>
      </div>
    );
  return (
    <div data-ui="phone" className={`${wrap} top-3 w-[388px] max-w-[calc(100vw-12px)] origin-top transition-transform max-[960px]:top-[64px] [@media(max-height:560px)]:!top-1 [@media(max-height:560px)]:scale-[.72] ${game.phoneBig ? "scale-[1.35] max-sm:scale-100" : ""}`}>
      <div className="border border-white/15 bg-black p-[5px] shadow-2xl">
        <div className="phone-screen flex h-[168px] flex-col overflow-hidden bg-[#0e0e0e]">
          <header className="flex h-7 shrink-0 items-stretch border-b border-white/10 text-[10px] tabular-nums text-neutral-400">
            {TABS.map((t) => (
              <button key={t.id} onClick={(e) => { game.setTab(t.id); e.currentTarget.blur(); }}
                className={`relative px-2 text-[11px] font-bold uppercase ${tab === t.id ? "bg-white text-black" : "text-neutral-300"}`}>
                {t.label}
                {t.id === "orders" && waiting > 0 && !game.ride && <i className="absolute right-0.5 top-1 h-1.5 w-1.5 bg-current" />}
              </button>
            ))}
            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 overflow-hidden whitespace-nowrap px-1">
              <span>{clock(game.save.minutes)} · д{game.save.day}</span>
              <span className="truncate uppercase">{WEATHER[game.weather].label}</span>
              <b className="text-white">{game.rating.toFixed(1)}</b>
            </div>
            <button onClick={(e) => { game.togglePhone(); e.currentTarget.blur(); }} title="Свернуть (P)" aria-label="Свернуть телефон"
              className="flex w-8 shrink-0 items-center justify-center border-l border-white/10 text-white">
              <span className="fz-chevron mt-1 -rotate-45" />
            </button>
          </header>
          <Scroll className="min-h-0 flex-1" resetKey={tab}>
            {tab === "street" ? <StreetApp game={game} /> : tab === "quests" ? <EventsApp game={game} /> : <OrdersApp game={game} />}
          </Scroll>
        </div>
      </div>
    </div>
  );
}
