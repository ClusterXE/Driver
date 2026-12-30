// Сцена внутри здания: кинополосы, название места и реплики.
import { useEffect } from "react";
import type { Game } from "../game/engine";
import { VENUES } from "../game/venues";

export default function Cinema({ game }: { game: Game }) {
  const c = game.venues.cine!;
  const line = c.phase === "scene" ? c.lines[c.i] : null;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        game.nextLine();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [game]);
  if (c.hold) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 text-white">
      <div className="absolute inset-x-0 top-0 flex h-[9vh] items-center justify-center bg-black">
        <b className="text-sm uppercase italic tracking-[.3em]">{VENUES[c.id].name}</b>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex min-h-[18vh] items-center justify-center bg-black px-4 py-3">
        {line && (
          <button key={c.i} onClick={(e) => { game.nextLine(); e.currentTarget.blur(); }} className="pointer-events-auto flex w-full max-w-2xl items-center gap-4 text-left">
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-black uppercase tracking-widest text-accent-400">{line[0]}</span>
              <span className="block text-[15px] leading-snug">{line[1]}</span>
            </span>
            <span className="shrink-0 rounded-md bg-white px-4 py-2 text-xs font-black uppercase text-black">Дальше ▸</span>
          </button>
        )}
      </div>
    </div>
  );
}
