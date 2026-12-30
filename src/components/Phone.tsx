import { PAX, WEATHER, timeInfo } from "../game/economy";
import { CHALLENGES, MEDALS, dailyOf } from "../game/challenges";
import { MAX_LEVEL, levelInfo } from "../game/progress";
import type { VoiceMode } from "../game/tts";
import type { Game, PhoneTab } from "../game/engine";
import { Btn, Icon, Stars, clock, money } from "./ui";

const TABS: { id: PhoneTab; label: string }[] = [
  { id: "orders", label: "Заказы" },
  { id: "quests", label: "События" },
  { id: "radio", label: "Радио" },
  { id: "biz", label: "Сервис" },
  { id: "profile", label: "Уровень" },
];

const label = "text-[9px] font-semibold uppercase tracking-[.14em] text-slate-500";
const card = "rounded-lg bg-white/[.04] ring-1 ring-inset ring-white/[.07]";

function OrdersApp({ game }: { game: Game }) {
  const { ride, result, orders } = game;
  if (result)
    return (
      <div className="flex h-full flex-col items-center gap-1 overflow-y-auto p-2 text-center">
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
        <Btn tone="accent" className="mt-auto w-full shrink-0" onClick={() => game.closeResult()}>Готово</Btn>
      </div>
    );

  if (ride) {
    const o = ride.order;
    const p = PAX[o.type];
    const toPick = ride.phase === "toPickup" || ride.phase === "boarding";
    const left = Math.ceil(o.eta - ride.elapsed);
    const status = ride.phase === "toPickup" ? "Подъезжайте к клиенту" : ride.phase === "boarding" ? "Посадка…" : ride.phase === "leaving" ? "Высадка…" : "Везём в точку B";
    return (
      <div className="flex h-full flex-col gap-1 overflow-y-auto p-2 text-[11px]">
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
            <span>Оценка <b className="text-accent-300">★ {ride.score.toFixed(1)}</b></span>
            <span className={`tabular-nums ${left < 0 ? "text-rose-300" : "text-slate-400"}`}>{left < 0 ? `опоздание ${-left} с` : `в запасе ${left} с`}</span>
          </div>
        )}
        <div className="mt-auto flex gap-1.5">
          <Btn tone={game.save.autoAccept ? "good" : "ghost"} title="Следующий заказ примется сам" onClick={() => game.toggleAutoAccept()}>⚡ Авто {game.save.autoAccept ? "вкл" : "выкл"}</Btn>
          {ride.phase !== "leaving" && <Btn tone="bad" onClick={() => game.cancelRide()}>Отменить</Btn>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-1.5 overflow-y-auto p-2">
      <div className="flex items-center justify-between">
        <span className={`${label} min-w-0 truncate`}>Тариф ×{(timeInfo(game.hour).mult * WEATHER[game.weather].price).toFixed(2)}</span>
        <div className="flex shrink-0 gap-1">
          <Btn tone={game.save.autoAccept ? "accent" : "ghost"} title="Принимать самый выгодный заказ автоматически" onClick={() => game.toggleAutoAccept()}>⚡ Автоприём {game.save.autoAccept ? "вкл" : "выкл"}</Btn>
          <Btn tone={game.online ? "good" : "ghost"} onClick={() => game.toggleOnline()}>{game.online ? "● На линии" : "Офлайн"}</Btn>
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
              <Btn onClick={() => game.declineOrder(o.id)}>✕</Btn>
              <Btn tone="accent" onClick={() => game.acceptOrder(o.id)}>Принять{i === 0 ? " ⏎" : ""}</Btn>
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
      <div className="flex h-full flex-col gap-1 overflow-y-auto p-2 text-[11px]">
        <div className={label}>{sp ? sp.def.client : `${m!.def.client} · этап ${m!.i + 1} из ${m!.def.stages.length}`}</div>
        <div className="text-sm font-bold">{sp ? `${sp.def.icon} ${sp.def.title}` : `${m!.def.icon} ${m!.def.title}`}</div>
        <div className={`${card} px-2 py-1`}>{sp ? sp.objective : m!.def.stages[m!.i].goal}</div>
        <Btn tone="bad" className="mt-auto w-full shrink-0" onClick={() => (sp ? game.cancelSpecial() : game.cancelMission())}>Отменить задание</Btn>
      </div>
    );
  return (
    <div className="flex h-full flex-col gap-1 overflow-y-auto p-1.5 text-[11px]">
      {s.story && <div className={`${card} px-2 py-1 text-accent-200`}>💬 Есть история для следующего пассажира</div>}
      <div className={label}>Челленджи · медали {Object.values(s.medals).reduce((a, b) => a + b, 0)}/{CHALLENGES.length * 3}</div>
      {CHALLENGES.map((c) => {
        const daily = dailyOf(s.day) === c.id && s.dailyDone !== s.day;
        const medal = s.medals[c.id] ?? (c.id in s.records ? 1 : 0);
        return (
          <button key={c.id} onClick={(e) => { game.navChallenge(c.id); e.currentTarget.blur(); }} title={`${c.desc}. Нажмите — маршрут`}
            className={`${card} flex shrink-0 items-center gap-2 px-2 py-0.5 text-left ${game.navPoint?.name === c.title ? "!ring-sky-400" : ""}`}>
            <span>{c.icon}</span>
            <span className="min-w-0 flex-1 truncate">{c.title}{daily && <b className="ml-1 text-rose-300">×2 дня</b>}</span>
            {medal > 0 && <span>{MEDALS[medal]} <span className="text-slate-400">{s.records[c.id]} с</span></span>}
            {medal < 3 && <span className="text-accent-300">{money(c.reward * (daily ? 2 : 1) * (medal ? 0.4 : 1))}</span>}
          </button>
        );
      })}
    </div>
  );
}

const VOICES: { id: VoiceMode; name: string }[] = [
  { id: "system", name: "Системный" },
  { id: "off", name: "Выкл" },
];

function ProfileApp({ game }: { game: Game }) {
  const s = game.save;
  const info = levelInfo(s, game.rating);
  return (
    <div className="flex h-full flex-col gap-1 overflow-y-auto p-2 text-[11px]">
      <div className="flex items-baseline justify-between">
        <b className="text-sm">⭐ {info.level} лвл · {info.title}</b>
        <span className="text-emerald-300">пассивно {money(info.income)}/ч</span>
      </div>
      <div className="h-1.5 shrink-0 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-accent-400" style={{ width: `${info.progress * 100}%` }} /></div>
      <div className="flex justify-between text-[10px] text-slate-400">
        <span>{info.max ? "максимальный уровень" : `${info.xp} / ${info.need} опыта`}</span>
        {info.blocked ? <b className="text-rose-300">нужен рейтинг ★ {info.blocked}</b> : <span>из {MAX_LEVEL}</span>}
      </div>
      <div className={`${card} shrink-0 px-2 py-1`}>
        <div className="mb-0.5 flex justify-between"><span className={label}>Озвучка диалогов</span></div>
        <div className="flex gap-1">
          {VOICES.map((v) => (
            <Btn key={v.id} className="flex-1" tone={game.voice.mode === v.id ? "accent" : "ghost"} onClick={() => { game.voice.setMode(v.id); game.voice.load(); game.emit(); }}>{v.name}</Btn>
          ))}
        </div>
      </div>
    </div>
  );
}

function RadioApp({ game }: { game: Game }) {
  const a = game.audio;
  const act = (fn: () => void) => () => { fn(); game.emit(); };
  const st = a.stations[a.station];
  return (
    <div className="flex h-full flex-col gap-1.5 overflow-y-auto p-2">
      <div className={`${card} flex items-center gap-3 px-2.5 py-1.5`}>
        <button onClick={act(() => a.toggle())} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-400 text-white">
          <Icon name={a.playing ? "pause" : "play"} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5"><span className="text-sm font-bold">{st?.name}</span><span className="text-[10px] tabular-nums text-slate-500">{st?.freq} FM</span></div>
          <div className="truncate text-[10px] text-slate-400">{a.playing ? a.nowPlaying : "выключено"}</div>
        </div>
        {a.playing && (
          <div className="flex h-5 items-end gap-0.5">
            {[9, 18, 12, 16].map((h, i) => <span key={i} className="w-0.5 animate-pulse bg-accent-400" style={{ height: h, animationDelay: `${i * 0.2}s` }} />)}
          </div>
        )}
        {a.hasTracks && <Btn onClick={act(() => a.nextTrack())}><Icon name="next" size={14} /></Btn>}
      </div>
      <div className="grid grid-cols-4 gap-1">
        {a.stations.map((s, i) => (
          <Btn key={s.name} tone={i === a.station ? "accent" : "ghost"} onClick={act(() => a.tune(i))}>{s.name}</Btn>
        ))}
      </div>
      <div className="mt-auto flex items-center gap-2">
        <span className={label}>Громкость</span>
        <input type="range" min={0} max={1} step={0.05} defaultValue={a.volume} onChange={(e) => a.setVolume(+e.target.value)} className="min-w-0 flex-1 accent-accent-400" />
      </div>
    </div>
  );
}

function BizApp({ game }: { game: Game }) {
  const s = game.save;
  const row = `${card} flex items-center justify-between gap-2 px-2 py-1`;
  return (
    <div className="flex h-full flex-col gap-1 overflow-y-auto p-2 text-[11px]">
      <Btn tone="accent" className="w-full shrink-0 py-1.5" onClick={() => game.setShop(true)}>🏪 Бизнес и прокачка (B)</Btn>
      {(["fuel", "repair"] as const).map((k) => (
        <div key={k} className={row}>
          <span>{k === "fuel" ? "⛽ Топливо" : "🔧 Состояние"} <b className="tabular-nums">{Math.round(k === "fuel" ? s.fuel : s.health)}%</b></span>
          <Btn disabled={game.serviceCost(k) <= 0} onClick={() => game.service(k)}>{k === "fuel" ? "Заправить" : "Починить"} · {money(game.serviceCost(k))}</Btn>
        </div>
      ))}
      {!game.atStation && <Btn className="w-full shrink-0" onClick={() => game.toggleStationNav()}>{game.navStation ? "Отменить маршрут на АЗС" : "Маршрут на АЗС"}</Btn>}
      <Btn className="w-full shrink-0" onClick={() => game.toggleGarageNav()}>{game.navGarage ? "Отменить маршрут в гараж" : "🚗 Маршрут в гараж"}</Btn>
      <Btn className="w-full shrink-0" onClick={() => game.toggleRoofNav()}>{game.navRoof ? "Отменить маршрут к трамплину" : "🏙️ Трамплин на крыши (G)"}</Btn>
      {s.fuel <= 0 && <Btn tone="bad" className="w-full shrink-0" onClick={() => game.emergencyFuel()}>Техпомощь: +25% топлива · 600 ₽</Btn>}
    </div>
  );
}

export default function Phone({ game }: { game: Game }) {
  const tab = game.phoneTab;
  return (
    <div className={`absolute left-1/2 top-[56px] [@media(max-height:560px)]:!top-[40px] z-20 w-[398px] max-w-[calc(100vw-12px)] [@media(max-height:560px)]:scale-[.72] origin-top -translate-x-1/2 transition-transform ${game.phoneBig ? "scale-[1.35] max-sm:scale-100" : ""}`}>
      <div className="rounded-[26px] bg-[#05060a] p-[5px] shadow-2xl ring-1 ring-white/15">
        <div className="flex h-[148px] overflow-hidden rounded-[21px] bg-[#10131a] text-slate-100">
          <nav className="flex w-11 shrink-0 flex-col items-stretch border-r border-white/[.07]">
            {TABS.map((t) => (
              <button key={t.id} onClick={(e) => { game.setTab(t.id); e.currentTarget.blur(); }}
                className={`relative flex min-h-0 flex-1 flex-col items-center justify-center ${tab === t.id ? "text-accent-400" : "text-slate-500 hover:text-slate-300"}`}>
                {tab === t.id && <i className="absolute left-0 h-5 w-0.5 rounded-r bg-accent-400" />}
                <Icon name={t.id} size={13} />
                <span className="text-[7px] font-semibold leading-tight">{t.label}</span>
                {t.id === "orders" && game.orders.length > 0 && !game.ride && <i className="absolute right-1.5 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />}
              </button>
            ))}
          </nav>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex items-center justify-between border-b border-white/[.07] px-2.5 py-0.5 text-[10px] tabular-nums text-slate-400">
              <span>{clock(game.save.minutes)} · день {game.save.day}</span>
              <span>{WEATHER[game.weather].icon} {WEATHER[game.weather].label}</span>
              <span className="text-accent-300">★ {game.rating.toFixed(1)}</span>
              <b className="text-[11px] text-slate-100">{money(game.save.money)}</b>
            </header>
            <div className="min-h-0 flex-1">
              {tab === "orders" && <OrdersApp game={game} />}
              {tab === "quests" && <EventsApp game={game} />}
              {tab === "radio" && <RadioApp game={game} />}
              {tab === "biz" && <BizApp game={game} />}
              {tab === "profile" && <ProfileApp game={game} />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
