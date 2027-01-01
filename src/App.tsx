import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NewsBroadcast } from "./components/Activity";
import Chat from "./components/Chat";
import Cinema from "./components/Cinema";
import Dialog from "./components/Dialog";
import Garage from "./components/Garage";
import Hud from "./components/Hud";
import LevelBadge from "./components/LevelBadge";
import Menu from "./components/Menu";
import Phone from "./components/Phone";
import Radio from "./components/Radio";
import TrophyRoom from "./components/TrophyRoom";
import Settings from "./components/Settings";
import Shop from "./components/Shop";
import { RaceHud, StreetDock, Workshop } from "./components/Street";
import { Scroll } from "./components/Scroll";
import { Game } from "./game/engine";
import { useLayout } from "./hooks/useDevice";

const noop = () => () => {};
const zero = () => 0;

function Pause({ game }: { game: Game }) {
  const [settings, setSettings] = useState(false);
  const item = "fz-tile w-full px-4 py-3 text-left text-lg font-bold uppercase tracking-wide";
  return (
    <div data-ui="pause" className="absolute inset-0 z-40 bg-black/85 p-4 text-white backdrop-blur-sm sm:p-8">
      <Scroll className="h-full">
      <div className="m-auto flex w-full max-w-4xl flex-col gap-6 md:flex-row">
        <div className="fz-in w-full shrink-0 space-y-1 md:w-64">
          <h2 className="fz-title mb-3 border-b-4 border-white pb-1 text-4xl">Пауза</h2>
          <button className={item} data-on="true" onClick={() => game.togglePause()}>Продолжить</button>
          <button className={item} onClick={() => setSettings(!settings)}>Настройки</button>
          <button className={item} onClick={() => game.toMenu()}>В меню</button>
          <div className="kbd-hint pt-3 text-[11px] uppercase tracking-widest text-neutral-500">Esc · назад к игре</div>
        </div>
        {settings && (
          <div className="fz-panel min-w-0 flex-1 p-4">
            <Settings game={game} />
          </div>
        )}
      </div>
      </Scroll>
    </div>
  );
}

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState("");
  const layout = useLayout();
  const touch = layout !== "pc";
  useSyncExternalStore(game?.subscribe ?? noop, game?.getVersion ?? zero);

  useEffect(() => {
    let g: Game | null = null;
    try {
      g = new Game(host.current!);
      setGame(g);
    } catch (e) {
      console.error(e);
      setError("Не удалось запустить 3D-графику. Проверьте, включён ли WebGL.");
    }
    return () => g?.dispose();
  }, []);

  const playing = game?.ready && game.mode !== "menu";
  const cine = !!game?.venues?.cine;

  return (
    <div className={`fixed inset-0 select-none overflow-hidden bg-[#0d0d0d] font-sans ${touch ? `m ${layout}` : ""} ${game?.control === "turns" ? "turns" : ""} ${game?.school ? "school-on" : ""}`}>
      <div ref={host} className="absolute inset-0" />
      {(error || game?.error) && <div className="absolute inset-0 z-40 flex items-center justify-center p-6 text-center text-white">{error || game?.error}</div>}

      {playing && (
        <>
          {!cine && (
            <>
              {!game.races.active && <Phone game={game} />}
              <LevelBadge game={game} />
              {!touch && <Radio game={game} />}
              <StreetDock game={game} touch={touch} />
              <RaceHud game={game} />
              {game.races.workshopOpen && <Workshop game={game} />}
              <Hud game={game} touch={touch} />
              <Chat game={game} touch={touch} />
              {game.shopOpen && <Shop game={game} />}
              {game.trophyOpen && <TrophyRoom game={game} />}
              {game.dialog && game.mode === "play" && <Dialog game={game} />}
              {game.news && <NewsBroadcast game={game} />}
            </>
          )}
          {cine && <Cinema game={game} />}
          {game.garageOpen && <Garage game={game} />}
        </>
      )}

      {game?.mode === "paused" && <Pause game={game} />}
      {(!game || !game.ready || game.mode === "menu") && !error && <Menu game={game} />}
    </div>
  );
}
