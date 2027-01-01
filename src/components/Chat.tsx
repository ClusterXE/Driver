import { useState } from "react";
import type { Game } from "../game/engine";
import Caller, { QuestStrip } from "./Caller";

/** Разговор с пассажиром — справа снизу */
export default function Chat({ game, touch }: { game: Game; touch: boolean }) {
  const c = game.chat;
  const [fold, setFold] = useState(false);
  const empty = !c.name || (!c.messages.length && !c.typing);
  if (empty && !game.caller) return null;
  const mood = c.mood >= 75 ? { text: "доволен", color: "bg-emerald-400" } : c.mood >= 40 ? { text: "спокоен", color: "bg-sky-400" } : { text: "раздражён", color: "bg-rose-400" };
  // на телефоне — только последняя реплика, чтобы не закрывать дорогу
  const shown = c.messages.slice(touch ? -1 : -3);
  return (
    <div data-ui="chat" className={`absolute right-2 z-20 flex w-[320px] max-w-[calc(100vw-16px)] origin-bottom-right flex-col text-slate-100 [@media(max-height:560px)]:scale-[.72] ${touch ? "bottom-28" : "bottom-[222px] max-[900px]:bottom-[168px] [@media(max-height:560px)]:!bottom-[150px]"}`}>
      {!touch && <Caller game={game} />}
    <div className="flex flex-col overflow-hidden rounded-2xl bg-[#131313]/92 shadow-2xl ring-1 ring-white/10 backdrop-blur">
      <div className="flex items-center gap-2 border-b border-white/[.07] px-3 py-1" >
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-500 text-sm font-bold text-black">{(c.name || game.caller?.name || "?")[0]}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12px] font-semibold">{c.name || game.caller?.name}</div>
          <div className="text-[10px] text-slate-500">{c.story ? "задание" : mood.text}</div>
        </div>
        <button onClick={(e) => { c.setAuto(!c.auto); game.emit(); e.currentTarget.blur(); }} title="Отвечать пассажиру автоматически"
          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${c.auto ? "bg-emerald-400/20 text-emerald-300" : "bg-white/[.06] text-slate-400"}`}>
          авто
        </button>
        {touch && (
          <button aria-label={fold ? "Развернуть чат" : "Свернуть чат"} onClick={() => setFold(!fold)} className="flex w-9 items-center justify-center self-stretch">
            <span className={`fz-chevron ${fold ? "-rotate-45" : "rotate-[135deg]"}`} />
          </button>
        )}
        <div className="h-1 w-14 overflow-hidden rounded-full bg-white/10">
          <div className={`h-full transition-all duration-500 ${mood.color}`} style={{ width: `${c.mood}%` }} />
        </div>
      </div>
      {!(touch && fold) && <>
      <QuestStrip game={game} />
      <div className="flex max-h-40 flex-col justify-end gap-1 overflow-hidden px-2.5 py-2 text-[12px] leading-snug">
        {shown.map((m, i) =>
          m.from === "sys" ? (
            <div key={m.id} className="text-center text-[10px] font-semibold text-emerald-300">{m.text}</div>
          ) : (
            <div key={m.id} className={`max-w-[88%] rounded-xl px-2.5 py-1.5 ${m.from === "me" ? "self-end rounded-br-sm bg-blue-500 text-white" : "self-start rounded-bl-sm bg-white/[.08]"} ${i < shown.length - 2 ? "opacity-55" : ""}`}>
              {m.text}
            </div>
          ),
        )}
        {c.typing && <div className="w-fit animate-pulse rounded-xl rounded-bl-sm bg-white/[.08] px-3 py-1 text-slate-400">•••</div>}
      </div>
      {c.options.length > 0 && !c.selfAnswering && (!c.auto || c.story) && (
        <div className={`flex gap-1 border-t border-white/[.07] ${touch ? "p-1" : "p-2"} ${c.story || touch ? "" : "flex-col"}`}>
          {c.options.map((o, i) => (
            <button key={i} onClick={(e) => { game.reply(i); e.currentTarget.blur(); }} className={`flex items-center gap-2 border border-white/15 px-2 text-left text-[11px] ${touch ? "min-w-0 flex-1 leading-tight" : ""} ${c.story ? "flex-1 justify-center py-2 font-bold uppercase" : "py-1"} ${c.story && i === 0 ? "bg-white text-black" : "bg-white/[.04]"}`}>
              <kbd className="kbd-hint flex h-4 w-4 shrink-0 items-center justify-center bg-neutral-700 text-[9px] font-bold text-white">{i + 1}</kbd>
              {o.label.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").trim()}
            </button>
          ))}
        </div>
      )}
      </>}
    </div>
    </div>
  );
}
