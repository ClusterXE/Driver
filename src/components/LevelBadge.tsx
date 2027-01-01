// Плашка уровня слева сверху. По клику раскрывается меню: бизнес, прокачка, сервис, трофеи.
import { useState, type ReactNode } from "react";
import type { Game } from "../game/engine";
import { MAX_LEVEL, levelInfo } from "../game/progress";
import { RELICS } from "../game/relics";
import type { VoiceMode } from "../game/tts";
import { money } from "./ui";
import { reputation } from "../game/karma";
import { raceLevel } from "../game/racing";
import { Scroll } from "./Scroll";

const VOICES: { id: VoiceMode; name: string }[] = [
  { id: "system", name: "Голос системы" },
  { id: "off", name: "Без озвучки" },
];

function Tile({ title, note, onClick, disabled, wide }: { title: string; note?: ReactNode; onClick: () => void; disabled?: boolean; wide?: boolean }) {
  return (
    <button disabled={disabled} onClick={(e) => { onClick(); e.currentTarget.blur(); }}
      className={`fz-tile flex min-h-[46px] flex-col justify-end px-2.5 py-1.5 text-left ${wide ? "col-span-2" : ""}`}>
      <span className="fz-title text-[13px]">{title}</span>
      {note && <span className="text-[10px] leading-tight text-neutral-400">{note}</span>}
    </button>
  );
}

export default function LevelBadge({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  const info = levelInfo(game.save, game.rating);
  const s = game.save;
  const go = (fn: () => void) => () => { setOpen(false); fn(); game.emit(); };
  return (
    <div data-ui="badge" data-open={open} className="absolute left-3 top-3 z-20 w-[262px] max-w-[calc(100vw-24px)] origin-top-left text-white [@media(max-height:560px)]:scale-[.78] max-[960px]:scale-[.72]">
      <button onClick={(e) => { setOpen(!open); e.currentTarget.blur(); }} aria-expanded={open}
        className="fz-panel flex w-full items-stretch gap-2.5 text-left hover:border-white/40">
        <span className="badge-level flex w-14 shrink-0 flex-col items-center justify-center bg-white text-black">
          <b className="text-2xl leading-none tabular-nums">{info.level}</b>
          <span className="text-[9px] font-bold tracking-[.18em]">УР.</span>
        </span>
        <span className="min-w-0 flex-1 py-1.5">
          <span className="fz-title block truncate text-[13px]">{info.title}</span>
          <span className="block text-[15px] font-bold leading-tight tabular-nums">{money(s.money)}</span>
          <span className="mt-1 block h-[3px] bg-white/15"><span className="block h-full bg-white" style={{ width: `${info.progress * 100}%` }} /></span>
        </span>
        <span className="flex w-8 items-center justify-center text-neutral-400">
          <span className={`fz-chevron transition-transform duration-300 ${open ? "-rotate-45" : "rotate-[135deg]"}`} />
        </span>
      </button>

      <div className="fz-unfold" data-open={open}>
        <div>
          <Scroll className="mt-1 max-h-[calc(100vh-90px)]">
          <div className="fz-panel !bg-[#0a0a0b] space-y-1.5 p-2">
            <div className="flex justify-between text-[11px] text-neutral-400">
              <span>{info.max ? "Максимальный уровень" : `${info.xp} / ${info.need} опыта`}</span>
              <span>{info.blocked ? `нужен рейтинг ${info.blocked}` : `из ${MAX_LEVEL}`}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span>Рейтинг <b>{game.rating.toFixed(1)}</b> / 5</span>
              <span>Пассивно <b>{money(info.income)}/ч</b></span>
            </div>
            {(() => {
              const rep = reputation(s.karma);
              return (
                <div className="border border-white/15 p-1.5">
                  <div className="fz-label">Кто вы</div>
                  <div className="mt-0.5 grid grid-cols-3 gap-0.5 text-center text-[10px] font-bold uppercase">
                    {([["bad", "Плохой"], ["neutral", "Никакой"], ["good", "Хороший"]] as const).map(([id, name]) => (
                      <span key={id} className={rep.side === id ? "bg-white text-black" : "bg-white/10 text-neutral-500"}>{name}</span>
                    ))}
                  </div>
                  <div className="mt-1 text-[12px] leading-tight"><b>{rep.title}.</b> <span className="text-neutral-400">{rep.note}</span></div>
                  <div className="text-[11px] text-neutral-300">Уважение улиц {s.respect} · гонщик {raceLevel(s.raceXp).level} ур.</div>
                </div>
              );
            })()}
            <div className="fz-label">Империя</div>
            <div className="grid grid-cols-2 gap-1">
              <Tile wide title="Бизнес и прокачка" note={<>районы, контракты, водители<span className="kbd-hint"> (B)</span></>} onClick={go(() => game.setShop(true))} />
              <Tile title="Комната трофеев" note={`${(s.relics ?? []).length} из ${RELICS.length}`} onClick={go(() => game.setTrophy(true))} />
              <Tile title="Гараж" note={game.navGarage ? "отменить маршрут" : "проложить маршрут"} onClick={go(() => game.toggleGarageNav())} />
            </div>
            <div className="fz-label">Сервис</div>
            <div className="grid grid-cols-2 gap-1">
              <Tile title={`Топливо ${Math.round(s.fuel)}%`} note={`заправить · ${money(game.serviceCost("fuel"))}`} disabled={game.serviceCost("fuel") <= 0} onClick={() => { game.service("fuel"); game.emit(); }} />
              <Tile title={`Кузов ${Math.round(s.health)}%`} note={`починить · ${money(game.serviceCost("repair"))}`} disabled={game.serviceCost("repair") <= 0} onClick={() => { game.service("repair"); game.emit(); }} />
              <Tile title="Маршрут на АЗС" note={game.navStation ? "идёт, отменить" : undefined} onClick={go(() => game.toggleStationNav())} />
              <Tile title="На крыши" note={game.navRoof ? "идёт, отменить" : "трамплин"} onClick={go(() => game.toggleRoofNav())} />
              {s.fuel <= 0 && <Tile wide title="Техпомощь" note="+25% топлива за 600 ₽" onClick={go(() => game.emergencyFuel())} />}
            </div>
            <div className="fz-label">Озвучка диалогов</div>
            <div className="grid grid-cols-2 gap-1">
              {VOICES.map((v) => (
                <button key={v.id} data-on={game.voice.mode === v.id} onClick={(e) => { game.voice.setMode(v.id); game.voice.load(); game.emit(); e.currentTarget.blur(); }} className="fz-tile py-1 text-[11px] font-bold uppercase">{v.name}</button>
              ))}
            </div>
          </div>
          </Scroll>
        </div>
      </div>
    </div>
  );
}
