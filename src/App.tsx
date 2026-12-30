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
import Settings from "./components/Settings";
import Shop from "./components/Shop";
import { Game } from "./game/engine";

const noop = () => () => {};
const zero = () => 0;

function Pause({ game }: { game: Game }) {
  const [settings, setSettings] = useState(false);
  const item = "w-full -skew-x-12 px-6 py-3 text-left text-xl font-black uppercase italic transition hover:bg-white hover:text-black";
  return (
    <div className="absolute inset-0 z-40 flex overflow-y-auto bg-[#08090e]/85 p-5 text-white backdrop-blur-sm sm:p-10">
      <div className="m-auto flex w-full max-w-4xl flex-col gap-6 md:flex-row">
        <div className="w-full shrink-0 space-y-1 md:w-64">
          <h2 className="mb-3 text-4xl font-black uppercase italic">Пауза</h2>
          <button className={`${item} bg-accent-500`} onClick={() => game.togglePause()}>Продолжить</button>
          <button className={item} onClick={() => setSettings(!settings)}>Настройки</button>
          <button className={item} onClick={() => game.toMenu()}>В меню</button>
        </div>
        {settings && (
          <div className="min-w-0 flex-1 bg-[#10131c] p-4">
            <Settings game={game} />
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState("");
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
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
    <div className="fixed inset-0 select-none overflow-hidden bg-[#0b0d12] font-sans">
      <div ref={host} className="absolute inset-0" />
      {(error || game?.error) && <div className="absolute inset-0 z-40 flex items-center justify-center p-6 text-center text-white">{error || game?.error}</div>}

      {playing && (
        <>
          {!cine && (
            <>
              <Phone game={game} />
              <LevelBadge game={game} />
              <Hud game={game} touch={touch} />
              <Chat game={game} touch={touch} />
              {game.shopOpen && <Shop game={game} />}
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
