// Челленджи, спецзадания, автошкола и выпуск новостей.
import { MEDALS, TIERS, dailyOf, recordKey, tierOf } from "../game/challenges";
import { VENUES } from "../game/venues";
import type { Game } from "../game/engine";
import { Btn, money } from "./ui";
import { useLayout } from "../hooks/useDevice";

/** те же уроки словами и кнопками сенсорного экрана */
const TOUCH_LESSON: Record<string, [string, string[]]> = {
  "Разгон": ["Зажмите «Газ» и разгонитесь до 30 км/ч.", ["Газ"]],
  "Торможение": ["Теперь остановитесь полностью: «Тормоз».", ["Тормоз"]],
  "Руление": ["На ходу поверните влево и вправо.", ["◀ ▶"]],
  "Навигатор": ["Доедьте до метки по навигатору и остановитесь рядом.", ["Газ", "◀ ▶"]],
  "Ограничения": ["Держите 20–55 км/ч по дороге 6 секунд. На красный — стоим.", ["Газ"]],
  "Сигнал": ["Посигнальте пешеходам.", ["Сигнал"]],
  "Экзамен": ["Примите заказ в телефоне, заберите инструктора и довезите без нарушений.", ["Принять"]],
};

export function ChallengePrompt({ game }: { game: Game }) {
  const c = game.challenges.near!;
  const open = game.challenges.unlocked(c.id);
  const tier = Math.min(game.challenges.pick, open);
  const info = tierOf(c, tier);
  const record = game.save.records[recordKey(c.id, tier)];
  const daily = dailyOf(game.save.day) === c.id && game.save.dailyDone !== game.save.day;
  return (
    <div data-ui="challenge" className="absolute bottom-24 left-1/2 z-30 max-h-[70dvh] max-w-[calc(100vw-12px)] overflow-y-auto w-80 -translate-x-1/2 rounded-2xl bg-[#131313]/95 p-3 text-center text-white shadow-2xl ring-2 ring-violet-400/60">
      <div className="text-sm font-bold">{c.title} {MEDALS[game.save.medals[c.id] ?? 0]}</div>
      <div className="mt-0.5 text-[12px] text-slate-300">{c.desc}</div>
      <div className="mt-2 grid grid-cols-3 gap-1">
        {TIERS.map((t, i) => (
          <button key={t.name} disabled={i > open} onClick={(e) => { game.challenges.pick = i; game.emit(); e.currentTarget.blur(); }}
            className={`rounded-lg py-1 text-[11px] font-semibold ring-1 disabled:opacity-35 ${tier === i ? "bg-white text-[#131313] ring-white" : "ring-white/15"}`}>
            {i > open ? "" : ""}{t.name}
          </button>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[12px]">
        <span>{info.time} с{record !== undefined && ` · рекорд ${record}`}</span>
        <b className="text-emerald-300">{money((record === undefined ? info.reward : Math.round(info.reward * 0.35)) * (daily ? 2 : 1))}</b>
      </div>
      <Btn tone="accent" className="sticky bottom-0 mt-2 w-full shrink-0 py-2" onClick={() => game.acceptChallenge()}>Старт<span className="kbd-hint"> (E)</span></Btn>
    </div>
  );
}

/** задача активного спецзадания или челленджа */
export function ActivityCard({ game }: { game: Game }) {
  const sp = game.special;
  const ch = game.challenges.active;
  const br = game.briefing;
  const last = game.challenges.last;
  if (br)
    return (
      <div className="pointer-events-auto w-60 rounded-xl bg-[#131313]/94 px-3 py-2 text-right shadow-lg ring-1 ring-sky-400/50">
        <div className="text-[10px] font-semibold text-sky-300">{br.title}</div>
        <div className="text-[13px] font-semibold leading-snug">Заезжайте: {VENUES[br.venue].name}</div>
        <button onClick={(e) => { game.cancelBriefing(); e.currentTarget.blur(); }} className="mt-1 text-[11px] text-slate-400 hover:text-rose-300">отменить</button>
      </div>
    );
  if (!sp && !ch && last)
    return (
      <div className="pointer-events-auto w-60 rounded-xl bg-[#131313]/94 px-3 py-2 text-right shadow-lg ring-1 ring-white/15">
        <div className={`text-[11px] font-semibold ${last.win ? "text-emerald-300" : "text-rose-300"}`}>{last.def.title}</div>
        <div className="text-[13px] font-bold">{last.text}</div>
        <Btn tone="accent" className="mt-1 w-full" onClick={() => { game.challenges.retry(); game.emit(); }}>Ещё раз</Btn>
      </div>
    );
  if (!sp && !ch) return null;
  const title = sp ? sp.def.title : ch!.def.title;
  const objective = sp ? sp.objective : `${ch!.def.desc} · ${TIERS[ch!.tier].name}`;
  const time = sp ? sp.time : ch!.left;
  const progress = sp ? sp.progress : ch!.value / ch!.goal;
  const counter = sp ? sp.counter : `${Math.round(ch!.value)} из ${ch!.goal}${ch!.def.unit ? " " + ch!.def.unit : ""}`;
  return (
    <div className="pointer-events-auto w-60 rounded-xl bg-[#131313]/94 px-3 py-2 text-right shadow-lg ring-1 ring-fuchsia-400/50">
      <div className="text-[10px] font-semibold text-fuchsia-300">{title}</div>
      <div className="text-[12px] font-semibold leading-snug">{objective}</div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-fuchsia-400" style={{ width: `${Math.min(100, progress * 100)}%` }} /></div>
      <div className="mt-1 flex items-center justify-between text-[11px]">
        <button onClick={(e) => { if (sp) game.cancelSpecial(); else game.challenges.cancel(); e.currentTarget.blur(); }} className="text-slate-500 hover:text-rose-300">отменить</button>
        <span className="text-slate-300">{counter}</span>
        {time !== null && <b className={`tabular-nums ${time < 10 ? "animate-pulse text-rose-300" : "text-accent-300"}`}>{Math.ceil(time)} с</b>}
      </div>
    </div>
  );
}

export function SchoolCard({ game }: { game: Game }) {
  const s = game.school!;
  const l = s.lesson;
  const touch = useLayout() !== "pc";
  const [text, keys] = (touch && TOUCH_LESSON[l.title]) || [l.text, l.keys];
  return (
    <div data-ui="school" className="absolute right-3 top-[86px] z-20 w-64 rounded-2xl bg-[#131313]/96 p-3 text-white shadow-2xl ring-2 ring-accent-400/60 max-[1100px]:top-[225px] [@media(max-height:560px)]:!top-2 [@media(max-height:560px)]:w-52">
      <div className="text-[10px] font-semibold uppercase tracking-widest text-accent-300">Автошкола · урок {s.step + 1} из {s.total}</div>
      <div className="mt-1 text-base font-bold">{s.wait > 0 ? "Отлично!" : l.title}</div>
      <div className="text-[12px] leading-snug text-slate-300">{text}</div>
      <div className="mt-2 flex gap-1 [.m_&]:hidden">
        {keys.map((k) => <kbd key={k} className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold ring-1 ring-white/20">{k}</kbd>)}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-emerald-400 transition-all" style={{ width: `${s.progress * 100}%` }} /></div>
    </div>
  );
}

export function NewsBroadcast({ game }: { game: Game }) {
  const n = game.news!;
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0d0d0d]/85 p-3 text-white">
      <div className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[#171717] shadow-2xl ring-1 ring-white/15">
        <div className="flex items-center justify-between bg-red-600 px-4 py-2">
          <b className="tracking-widest">CITY NEWS 24</b>
          <span className="flex items-center gap-1.5 text-[11px] font-bold"><i className="h-2 w-2 animate-pulse rounded-full bg-white" />ПРЯМОЙ ЭФИР</span>
        </div>
        <div className="relative min-h-0">
          <img src={n.shot} alt="Кадр с места событий" className="max-h-[50vh] w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0">
            <div className="w-fit bg-red-600 px-3 py-0.5 text-[11px] font-black">СРОЧНО</div>
            <div className="bg-white px-3 py-1.5 text-lg font-black leading-tight text-slate-900">{n.headline}</div>
          </div>
        </div>
        <div className="p-4 text-[13px] leading-snug text-slate-200">{n.text}</div>
        <div className="overflow-hidden whitespace-nowrap border-t border-white/10 bg-slate-950 py-1 text-[11px] text-accent-300">
          <div className="inline-block animate-[ticker_18s_linear_infinite] pl-[100%]">
            Мэр благодарит таксиста · Рейтинг водителя растёт · Диспетчерская принимает поздравления · Коровы на ярмарку пока не вернулись · Погода переменчива
          </div>
        </div>
        <Btn tone="accent" className="m-3 py-2" onClick={() => game.closeNews()}>Выключить телевизор</Btn>
      </div>
    </div>
  );
}
