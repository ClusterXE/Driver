import type { Game, TurnKind } from "../game/engine";
import { RELICS } from "../game/relics";
import Dashboard from "./Dashboard";
import { ChallengePrompt, ActivityCard, SchoolCard } from "./Activity";

function Hold({ game, code, children, className = "" }: { game: Game; code: string; children: string; className?: string }) {
  return (
    <button
      className={`h-16 w-16 touch-none select-none border border-white/20 bg-black/75 text-sm font-bold uppercase text-white active:bg-white active:text-black ${className}`}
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
    <div className="absolute bottom-16 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1 max-md:bottom-28">
      {p && (
        <div className={`px-3 py-0.5 text-[11px] font-bold uppercase ${p.waiting ? "animate-pulse bg-white text-black" : "bg-black/85 text-white"}`}>
          {p.waiting ? "Куда поворачиваем?" : `Перекрёсток через ${Math.round(p.dist)} м`}
        </div>
      )}
      <div className="flex gap-1">
        {(["left", "straight", "right"] as TurnKind[]).map((k) => {
          const enabled = !!p?.options.includes(k);
          const chosen = enabled && p!.chosen === k;
          const rec = enabled && p!.recommended === k;
          return (
            <button key={k} disabled={!enabled} onClick={(e) => { game.chooseTurn(k); e.currentTarget.blur(); }}
              className={`relative flex h-12 w-24 flex-col items-center justify-center border-b-4 ${chosen ? "border-white bg-white text-black" : enabled ? `bg-black/85 text-white ${rec ? "border-white" : "border-white/15"}` : "border-transparent bg-black/45 text-white/25"}`}>
              <span className="fz-title text-[14px]">{TURN_LABEL[k][0]}</span>
              <span className="text-[9px] opacity-60">{rec && !chosen ? "по маршруту" : TURN_LABEL[k][1]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Hud({ game, touch }: { game: Game; touch: boolean }) {
  const turns = game.control === "turns";
  const found = game.save.relics?.length ?? 0;
  const bar = "fz-tile bg-black/70 px-2.5 py-1 text-[11px] font-bold uppercase text-white";
  return (
    <>
      <div className="pointer-events-none absolute left-3 top-[76px] z-[15] flex flex-col items-start gap-1 max-[960px]:top-[238px] [@media(max-height:560px)]:!top-[64px] [@media(max-height:560px)]:max-w-[200px]">
        {game.toasts.map((t) => (
          <div key={t.id} className={`fz-in max-w-[262px] border-l-4 bg-black/85 py-1.5 pl-2 pr-3 text-[12px] text-white ${t.tone === "warn" ? "border-y border-r border-white !bg-black" : t.tone === "good" ? "border-white" : t.tone === "bad" ? "border-neutral-600" : "border-neutral-400"}`}>
            {t.tone === "warn" && <div className="fz-label !text-white">Уведомление</div>}
            {t.text}
          </div>
        ))}
      </div>

      <Dashboard game={game} touch={touch} />

      <div className="absolute right-3 top-3 z-20 flex origin-top-right flex-col items-end gap-1 max-[960px]:right-1 max-[960px]:top-1 max-[960px]:scale-[.75]">
        <button onClick={(e) => { game.setTrophy(true); e.currentTarget.blur(); }} title="Комната трофеев" className="fz-panel flex items-stretch hover:border-white/40">
          <span className="flex items-center px-3 text-[10px] font-bold uppercase tracking-[.2em] text-neutral-400">Находки</span>
          <span className="bg-white px-3 py-1 text-xl font-bold tabular-nums text-black">{found}<span className="text-[12px] text-neutral-500"> / {RELICS.length}</span></span>
        </button>
        <div className="flex gap-1">
          <button onClick={(e) => { game.setControl(turns ? "full" : "turns"); e.currentTarget.blur(); }} title="Режим управления (T)" className={bar}>{turns ? "Повороты" : "Руль"}</button>
          <button onClick={(e) => { game.togglePause(); e.currentTarget.blur(); }} title="Пауза (Esc)" className={bar}>Пауза</button>
        </div>
      </div>

      {game.found && (
        <div className="fz-panel fz-in pointer-events-none absolute left-1/2 top-[190px] z-20 w-[360px] max-w-[calc(100vw-16px)] -translate-x-1/2">
          <div className="bg-white px-3 py-1 text-black"><span className="text-[10px] font-bold uppercase tracking-[.2em]">Новая находка</span><div className="fz-title text-lg">{game.found.def.title}</div></div>
          <div className="px-3 py-2 text-[12px] text-neutral-300">Историю можно прочитать в комнате трофеев.</div>
        </div>
      )}

      {game.challenges.near && !game.challenges.active && !game.races.active && <ChallengePrompt game={game} />}
      {game.school && <SchoolCard game={game} />}

      <div className="pointer-events-none absolute right-3 top-[86px] z-10 flex w-60 flex-col items-end gap-1 text-white max-[960px]:right-1 max-[960px]:top-[238px]">
        {game.wanted && (
          <div className="animate-pulse bg-white px-3 py-1.5 text-right text-[12px] font-bold uppercase text-black">
            Розыск · до полиции {Math.round(game.pursuit.gap)} м
            {game.wanted.bust > 0.1 && <div className="mt-1 h-1.5 w-40 overflow-hidden bg-black/20"><div className="h-full bg-black" style={{ width: `${Math.min(100, (game.wanted.bust / 1.8) * 100)}%` }} /></div>}
          </div>
        )}
        <ActivityCard game={game} />
        {game.mission && (
          <div className="fz-panel w-full border-r-4 !border-r-white px-3 py-2 text-right">
            <div className="fz-label">{game.mission.def.title} · {game.mission.i + 1}/{game.mission.def.stages.length}</div>
            <div className="text-[12px] font-bold leading-snug">{game.mission.def.stages[game.mission.i].goal}</div>
            {game.mission.left !== null && <div className={`text-xl font-bold tabular-nums ${game.mission.left < 10 ? "animate-pulse" : ""}`}>{Math.ceil(game.mission.left)} с</div>}
          </div>
        )}
      </div>
      {game.driftScore > 10 && (
        <div className="pointer-events-none absolute left-1/2 top-[45%] z-10 -translate-x-1/2 -translate-y-24 text-2xl font-bold uppercase text-white drop-shadow-[0_2px_4px_rgba(0,0,0,.8)]">
          ДРИФТ {Math.round(game.driftScore)}
        </div>
      )}

      {turns && <TurnPad game={game} />}
      {touch && !turns && (
        <>
          <div className="absolute bottom-4 left-3 z-20 flex gap-2">
            <Hold game={game} code="KeyA">Лево</Hold>
            <Hold game={game} code="KeyD">Право</Hold>
          </div>
          <div className="absolute bottom-4 right-3 z-20 flex items-end gap-2">
            <Hold game={game} code="ShiftLeft" className="!h-14 !w-14 !text-sm font-black">NOS</Hold>
            <Hold game={game} code="Space" className="!h-14 !w-14 !text-xs font-black">Ручник</Hold>
            <Hold game={game} code="KeyF" className="!h-16 !w-16 !text-xs font-black">Дрифт</Hold>
            <Hold game={game} code="KeyS">Тормоз</Hold>
            <Hold game={game} code="KeyW" className="!h-20 !w-20">Газ</Hold>
          </div>
        </>
      )}
    </>
  );
}
