import type { Game, TurnKind } from "../game/engine";
import { Icon } from "./ui";

function Bar({ icon, value }: { icon: string; value: number }) {
  return (
    <div className="flex items-center gap-1.5 text-slate-400">
      <Icon name={icon} size={12} />
      <div className="h-1 w-20 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full ${value < 25 ? "animate-pulse bg-rose-400" : value < 55 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${value}%` }} />
      </div>
      <span className="w-7 text-right text-[10px] tabular-nums">{Math.round(value)}%</span>
    </div>
  );
}

function Hold({ game, code, children, className = "" }: { game: Game; code: string; children: string; className?: string }) {
  return (
    <button
      className={`h-16 w-16 touch-none select-none rounded-full bg-[#10131a]/75 text-2xl text-white ring-1 ring-white/15 active:bg-amber-400 ${className}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); game.setKey(code, true); }}
      onPointerUp={() => game.setKey(code, false)}
      onPointerCancel={() => game.setKey(code, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

const TURN_LABEL: Record<TurnKind, [string, string]> = { left: ["Налево", "A"], straight: ["Прямо", "W"], right: ["Направо", "D"] };

function TurnPad({ game }: { game: Game }) {
  const p = game.turnPrompt;
  return (
    <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5 max-md:bottom-28">
      {p && (
        <div className={`rounded-full px-3 py-1 text-[11px] font-semibold ring-1 ring-white/10 ${p.waiting ? "animate-pulse bg-amber-400 text-[#14161b]" : "bg-[#10131a]/90 text-slate-200"}`}>
          {p.waiting ? "Куда поворачиваем?" : `Перекрёсток через ${Math.round(p.dist)} м`}
        </div>
      )}
      <div className="flex gap-2">
        {(["left", "straight", "right"] as TurnKind[]).map((k) => {
          const enabled = !!p?.options.includes(k);
          const chosen = enabled && p!.chosen === k;
          const rec = enabled && p!.recommended === k;
          return (
            <button
              key={k}
              disabled={!enabled}
              onClick={(e) => { game.chooseTurn(k); e.currentTarget.blur(); }}
              className={`relative flex h-16 w-20 flex-col items-center justify-center gap-0.5 rounded-2xl ring-2 transition active:scale-95 ${
                chosen ? "bg-amber-400 text-[#14161b] ring-amber-300" : enabled ? `bg-[#10131a]/92 text-white ${rec ? "ring-blue-500" : "ring-white/10"}` : "bg-[#10131a]/50 text-white/20 ring-white/5"
              }`}
            >
              <Icon name={k} size={24} />
              <span className="text-[9px] font-semibold">{TURN_LABEL[k][0]} · {TURN_LABEL[k][1]}</span>
              {rec && !chosen && <span className="absolute -top-2 rounded-full bg-blue-500 px-1.5 text-[8px] font-bold text-white">маршрут</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Hud({ game, touch }: { game: Game; touch: boolean }) {
  const { save } = game;
  const turns = game.control === "turns";
  return (
    <>
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col items-start gap-1.5 max-[1100px]:left-1/2 max-[1100px]:top-[200px] max-[1100px]:-translate-x-1/2 max-[1100px]:items-center [@media(max-height:560px)]:!left-2 [@media(max-height:560px)]:!top-2 [@media(max-height:560px)]:!translate-x-0 [@media(max-height:560px)]:!items-start [@media(max-height:560px)]:max-w-[220px]">
        {game.toasts.map((t) => (
          <div key={t.id} className="flex max-w-[260px] items-center gap-2 rounded-lg bg-[#10131a]/92 py-1.5 pl-2 pr-3 text-[12px] font-medium text-white shadow-lg ring-1 ring-white/10">
            <i className={`h-4 w-1 shrink-0 rounded-full ${t.tone === "good" ? "bg-emerald-400" : t.tone === "bad" ? "bg-rose-400" : "bg-blue-400"}`} />
            {t.text}
          </div>
        ))}
      </div>

      <div className={`absolute z-10 rounded-2xl bg-[#10131a]/90 p-3 text-white ring-1 ring-white/10 backdrop-blur ${touch ? "left-2 top-[200px] scale-90" : "bottom-3 left-3"}`}>
        <div className="mb-1.5 flex items-end gap-1.5">
          <span className={`text-4xl font-bold leading-none tabular-nums ${game.kmh > (game.onHighway ? 112 : 67) ? "text-rose-400" : ""}`}>{game.kmh}</span>
          <span className="text-[10px] text-slate-500">км/ч</span>
          <span className="ml-auto flex h-7 w-7 items-center justify-center rounded-full border-[3px] border-rose-500 bg-white text-[10px] font-bold text-[#14161b]">{game.onHighway ? 110 : 65}</span>
        </div>
        <Bar icon="fuel" value={save.fuel} />
        <Bar icon="wrench" value={save.health} />
        <div className="flex items-center gap-1.5 text-sky-300" title="Нитро — Shift">
          <span className="w-3 text-[10px] font-black">N</span>
          <div className="h-1 w-20 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full ${game.boosting ? "bg-orange-400" : "bg-sky-400"}`} style={{ width: `${(game.nitro / game.nitroCap) * 100}%` }} />
          </div>
          <span className="w-7 text-right text-[10px]">⇧</span>
        </div>
        {(game.heat > 5 || game.wanted) && (
          <div className="mt-1 flex items-center gap-1.5 text-rose-300" title="Внимание полиции">
            <span className="w-3 text-[10px]">🚓</span>
            <div className="h-1 w-20 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-rose-500" style={{ width: `${game.wanted ? 100 : game.heat}%` }} />
            </div>
          </div>
        )}
        <button onClick={(e) => { game.setShop(true); e.currentTarget.blur(); }} className="mt-2 w-full rounded-lg bg-white/[.08] py-1 text-[11px] font-semibold hover:bg-white/15">🏪 Бизнес · B</button>
        <div className="mt-1 flex rounded-lg bg-white/[.06] p-0.5 text-[10px] font-semibold">
          {(["full", "turns"] as const).map((m) => (
            <button key={m} onClick={(e) => { game.setControl(m); e.currentTarget.blur(); }} className={`flex-1 rounded-md px-2 py-1 ${game.control === m ? "bg-amber-400 text-[#14161b]" : "text-slate-400"}`}>
              {m === "full" ? "Руль" : "Повороты"}
            </button>
          ))}
        </div>
        <button onClick={(e) => { game.togglePause(); e.currentTarget.blur(); }} className="mt-1 w-full rounded-md py-0.5 text-[10px] text-slate-500 hover:text-white">Пауза · Esc</button>
      </div>

      <div className="pointer-events-none absolute right-3 top-3 z-10 flex w-60 flex-col items-end gap-1.5 text-white max-[1100px]:right-2 max-[1100px]:top-[168px]">
        {game.wanted && (
          <div className="animate-pulse rounded-xl bg-rose-600 px-3 py-1.5 text-right text-[12px] font-bold shadow-lg">
            РОЗЫСК · до полиции {Math.round(game.pursuit.gap)} м
            {game.wanted.bust > 0.1 && <div className="mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-black/30"><div className="h-full bg-white" style={{ width: `${Math.min(100, (game.wanted.bust / 1.8) * 100)}%` }} /></div>}
          </div>
        )}
        {game.mission && (
          <div className="rounded-xl bg-[#10131a]/92 px-3 py-2 text-right shadow-lg ring-1 ring-violet-400/40">
            <div className="text-[10px] font-semibold text-violet-300">{game.mission.def.icon} {game.mission.def.title} · {game.mission.i + 1}/{game.mission.def.stages.length}</div>
            <div className="text-[12px] font-semibold leading-snug">{game.mission.def.stages[game.mission.i].goal}</div>
            {game.mission.left !== null && <div className={`text-lg font-bold tabular-nums ${game.mission.left < 10 ? "text-rose-400" : "text-amber-300"}`}>{Math.ceil(game.mission.left)} с</div>}
          </div>
        )}
      </div>
      {game.driftScore > 10 && (
        <div className="pointer-events-none absolute left-1/2 top-[45%] z-10 -translate-x-1/2 -translate-y-24 text-2xl font-black italic text-amber-300 drop-shadow-[0_2px_4px_rgba(0,0,0,.8)]">
          ДРИФТ {Math.round(game.driftScore)}
        </div>
      )}

      {turns && <TurnPad game={game} />}
      {touch && !turns && (
        <>
          <div className="absolute bottom-4 left-3 z-20 flex gap-2">
            <Hold game={game} code="KeyA">◀</Hold>
            <Hold game={game} code="KeyD">▶</Hold>
          </div>
          <div className="absolute bottom-4 right-3 z-20 flex items-end gap-2">
            <Hold game={game} code="ShiftLeft" className="!h-14 !w-14 !text-sm font-black">NOS</Hold>
            <Hold game={game} code="Space" className="!h-14 !w-14 !text-xs font-black">ДРИФТ</Hold>
            <Hold game={game} code="KeyS">▼</Hold>
            <Hold game={game} code="KeyW" className="!h-20 !w-20">▲</Hold>
          </div>
        </>
      )}
    </>
  );
}
