// Приложение «Улица»: гонки, связи и специальные мастерские.
import { useState } from "react";
import type { Game } from "../game/engine";
import { CONNECTIONS, RACES, WORKSHOPS, isStreetNight, raceLevel } from "../game/racing";
import { Btn } from "./ui";

const PAGES = [["race", "Гонки"], ["link", "Связи"], ["shop", "Мастерские"]] as const;

export default function StreetApp({ game }: { game: Game }) {
  const [page, setPage] = useState<(typeof PAGES)[number][0]>("race");
  const night = isStreetNight(game.hour);
  const lvl = raceLevel(game.save.raceXp);
  const row = "flex items-center justify-between gap-2 border border-white/10 bg-white/[.04] px-2 py-0.5 text-left";
  return (
    <div className="flex flex-col gap-0.5 p-1 text-[10px]">
      <div className="flex items-center gap-1">
        {PAGES.map(([id, name]) => (
          <Btn key={id} className="!px-1.5 !py-0 !text-[10px]" tone={page === id ? "accent" : "ghost"} onClick={() => setPage(id)}>{name}</Btn>
        ))}
        <span className="ml-auto whitespace-nowrap font-bold uppercase">Уважение {game.save.respect} · гонщик {lvl.level}{lvl.next !== null && ` (${game.save.raceXp}/${lvl.next})`}</span>
      </div>
      {page === "race" && (
        <>
          {RACES.map((r) => {
            const closed = r.kind === "street" && !night;
            const on = game.navPoint?.name === r.title;
            return (
              <button key={r.id} data-on={on} className={`${row} ${closed ? "opacity-45" : ""}`} onClick={(e) => { game.raceNav(game.races.startSpot(r)); e.currentTarget.blur(); }}>
                <b className="truncate">{r.title}</b>
                <span className="whitespace-nowrap">{closed ? "с 22:00" : on ? "маршрут идёт" : r.note}</span>
              </button>
            );
          })}
          {!night && <Btn className="!py-0 !text-[10px]" onClick={() => game.waitForNight()}>Отдохнуть до ночи</Btn>}
        </>
      )}
      {page === "link" && CONNECTIONS.map((c) => (
        <button key={c.id} className={`${row} !py-1 ${game.save.respect < c.cost ? "opacity-45" : ""}`} onClick={(e) => { game.races.connect(c.id); game.emit(); e.currentTarget.blur(); }}>
          <span className="min-w-0 truncate"><b>{c.name}</b> · {c.desc}</span>
          <b className="whitespace-nowrap">{c.cost} ув.</b>
        </button>
      ))}
      {page === "shop" && (
        <>
          {WORKSHOPS.map((w) => (
            <button key={w.id} data-on={game.navPoint?.name === w.name} className={`${row} !py-1.5`} onClick={(e) => { game.raceNav(game.races.workshopSpot(w.id)); e.currentTarget.blur(); }}>
              <b className="truncate">{w.name}</b>
              <span className="whitespace-nowrap">маршрут</span>
            </button>
          ))}
          <div className="px-1 py-1 text-neutral-400">Победы в гонках поднимают уровень гонщика и открывают новые детали.</div>
        </>
      )}
    </div>
  );
}
