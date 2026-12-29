import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Hud from "./components/Hud";
import Phone from "./components/Phone";
import { Game } from "./game/engine";

const noop = () => () => {};
const zero = () => 0;

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState("");
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const [confirmNew, setConfirmNew] = useState(false);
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

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-900 font-sans">
      <div ref={host} className="absolute inset-0" />
      {error && <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-white">{error}</div>}

      {game && game.mode !== "menu" && (
        <>
          <Phone game={game} />
          <Hud game={game} touch={touch} />
        </>
      )}

      {game?.mode === "paused" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="flex flex-col gap-3 rounded-2xl bg-slate-900 p-8 text-center text-white">
            <h2 className="text-2xl font-black">Пауза</h2>
            <button onClick={() => game.togglePause()} className="rounded-xl bg-amber-400 px-10 py-2 font-bold text-slate-900">Продолжить</button>
            <button onClick={() => { game.audio.setMuted(!game.audio.muted); game.persist(); }} className="rounded-xl bg-slate-700 px-10 py-2">
              {game.audio.muted ? "🔇 Звук выключен" : "🔊 Звук включён"}
            </button>
          </div>
        </div>
      )}

      {game?.mode === "menu" && (
        <div className="absolute inset-0 z-30 flex overflow-y-auto bg-gradient-to-r from-slate-950/95 via-slate-950/70 to-transparent p-6 text-white">
          <div className="my-auto max-w-md space-y-4 sm:pl-8">
            <div className="inline-block rounded-md bg-amber-400 px-3 py-1 text-xs font-black tracking-widest text-slate-900">🚕 SIM · TYCOON</div>
            <h1 className="text-5xl font-black leading-none sm:text-6xl">ТАКСИ<br /><span className="text-amber-400">МАГНАТ</span></h1>
            <p className="text-slate-300">Берите заказы, везите пассажиров по навигатору, заслуживайте пять звёзд и чаевые, а потом постройте свой таксопарк.</p>
            <ul className="space-y-1 text-sm text-slate-400">
              <li>📱 Примите заказ в телефоне → езжайте в точку А → отвезите в точку Б</li>
              <li>⭐ Без аварий, красного света, встречки и резких манёвров</li>
              <li>🌧️ Ночь, час пик и непогода — дороже, но сложнее</li>
              <li>⌨️ WASD / стрелки, пробел — ручник, H — сигнал</li>
            </ul>
            <div className="flex flex-wrap gap-3">
              <button onClick={() => game.start(false)} className="rounded-xl bg-amber-400 px-7 py-3 font-black text-slate-900 hover:bg-amber-300">
                {game.hasSave ? "Продолжить смену" : "Начать смену"}
              </button>
              {game.hasSave && (
                <button onClick={() => (confirmNew ? game.start(true) : setConfirmNew(true))} className="rounded-xl border border-slate-600 px-5 py-3 hover:bg-slate-800">
                  {confirmNew ? "Точно стереть прогресс?" : "Новая игра"}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500">3D-модели: KayKit City Builder Bits (Kay Lousberg, CC0)</p>
          </div>
        </div>
      )}
    </div>
  );
}
