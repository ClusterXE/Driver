// Челленджи, спецзадания, автошкола и выпуск новостей.
import { dailyOf } from "../game/challenges";
import type { Game } from "../game/engine";
import { Btn, money } from "./ui";

export function ChallengePrompt({ game }: { game: Game }) {
  const c = game.challenges.near!;
  const record = game.save.records[c.id];
  return (
    <div className="absolute bottom-24 left-1/2 z-20 w-72 -translate-x-1/2 rounded-2xl bg-[#10131a]/95 p-3 text-center text-white shadow-2xl ring-2 ring-violet-400/60">
      <div className="text-sm font-bold">{c.icon} {c.title}</div>
      <div className="mt-0.5 text-[11px] text-slate-400">{c.desc} · {c.time} с</div>
      <div className="text-[11px] text-amber-300">
        {dailyOf(game.save.day) === c.id && game.save.dailyDone !== game.save.day && "📅 ×2 · "}
        {record === undefined ? `Награда ${money(c.reward)} · ${c.xp} опыта` : `Рекорд ${record} с · повтор ${money(Math.round(c.reward * 0.4))}`}
      </div>
      <div className="text-[10px] text-slate-400">🥇 до {Math.round(c.time * 0.55)} с · 🥈 до {Math.round(c.time * 0.75)} с · 🥉 успеть</div>
      <Btn tone="accent" className="mt-2 w-full py-2" onClick={() => game.acceptChallenge()}>Взять челлендж (E)</Btn>
    </div>
  );
}

/** задача активного спецзадания или челленджа */
export function ActivityCard({ game }: { game: Game }) {
  const sp = game.special;
  const ch = game.challenges.active;
  if (!sp && !ch) return null;
  const icon = sp ? sp.def.icon : ch!.def.icon;
  const title = sp ? sp.def.title : ch!.def.title;
  const objective = sp ? sp.objective : ch!.def.desc;
  const time = sp ? sp.time : ch!.left;
  const progress = sp ? sp.progress : ch!.value / ch!.def.goal;
  const counter = sp ? sp.counter : `${Math.round(ch!.value)} из ${ch!.def.goal}`;
  return (
    <div className="pointer-events-auto w-60 rounded-xl bg-[#10131a]/94 px-3 py-2 text-right shadow-lg ring-1 ring-fuchsia-400/50">
      <div className="text-[10px] font-semibold text-fuchsia-300">{icon} {title}</div>
      <div className="text-[12px] font-semibold leading-snug">{objective}</div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-fuchsia-400" style={{ width: `${Math.min(100, progress * 100)}%` }} /></div>
      <div className="mt-1 flex items-center justify-between text-[11px]">
        <button onClick={(e) => { if (sp) game.cancelSpecial(); else game.challenges.cancel(); e.currentTarget.blur(); }} className="text-slate-500 hover:text-rose-300">отменить</button>
        <span className="text-slate-300">{counter}</span>
        {time !== null && <b className={`tabular-nums ${time < 10 ? "animate-pulse text-rose-300" : "text-amber-300"}`}>{Math.ceil(time)} с</b>}
      </div>
    </div>
  );
}

export function SchoolCard({ game }: { game: Game }) {
  const s = game.school!;
  const l = s.lesson;
  return (
    <div className="absolute right-3 top-3 z-20 w-64 rounded-2xl bg-[#10131a]/96 p-3 text-white shadow-2xl ring-2 ring-amber-400/60 max-[1100px]:top-[225px] [@media(max-height:560px)]:!top-2 [@media(max-height:560px)]:w-52">
      <div className="text-[10px] font-semibold uppercase tracking-widest text-amber-300">🎓 Автошкола · урок {s.step + 1} из {s.total}</div>
      <div className="mt-1 text-base font-bold">{s.wait > 0 ? "✅ Отлично!" : l.title}</div>
      <div className="text-[12px] leading-snug text-slate-300">{l.text}</div>
      <div className="mt-2 flex gap-1">
        {l.keys.map((k) => <kbd key={k} className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold ring-1 ring-white/20">{k}</kbd>)}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-emerald-400 transition-all" style={{ width: `${s.progress * 100}%` }} /></div>
    </div>
  );
}

export function NewsBroadcast({ game }: { game: Game }) {
  const n = game.news!;
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0b0d12]/85 p-3 text-white">
      <div className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[#0f172a] shadow-2xl ring-1 ring-white/15">
        <div className="flex items-center justify-between bg-red-600 px-4 py-2">
          <b className="tracking-widest">📺 CITY NEWS 24</b>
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
        <div className="overflow-hidden whitespace-nowrap border-t border-white/10 bg-slate-950 py-1 text-[11px] text-amber-300">
          <div className="inline-block animate-[ticker_18s_linear_infinite] pl-[100%]">
            Мэр благодарит таксиста · Рейтинг водителя растёт · Диспетчерская принимает поздравления · Коровы на ярмарку пока не вернулись · Погода переменчива
          </div>
        </div>
        <Btn tone="accent" className="m-3 py-2" onClick={() => game.closeNews()}>Выключить телевизор</Btn>
      </div>
    </div>
  );
}
