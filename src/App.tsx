import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NewsBroadcast } from "./components/Activity";
import Chat from "./components/Chat";
import Garage from "./components/Garage";
import Dialog from "./components/Dialog";
import Hud from "./components/Hud";
import LevelBadge from "./components/LevelBadge";
import Phone from "./components/Phone";
import Shop from "./components/Shop";
import { Game, type ControlMode } from "./game/engine";

const noop = () => () => {};
const zero = () => 0;

const KEYS = [
  ["WASD / стрелки", "езда (в режиме «Повороты» — выбор направления)"],
  ["Пробел · H", "ручник (с поворотом — дрифт) · сигнал"],
  ["Shift", "нитро"],
  ["J", "события и челленджи"],
  ["1 2 3 4", "ответы пассажиру и в диалогах"],
  ["V", "спецприём во время задания"],
  ["G", "маршрут к трамплину на крыши"],
  ["E", "взять челлендж у светящегося столба"],
  ["Q · Tab · Enter", "приложения · увеличить телефон · принять"],
  ["T · C", "режим управления · масштаб"],
  ["M · N", "радио · следующая станция"],
  ["B", "бизнес и прокачка · гараж — заезжайте на площади"],
];

function ControlSwitch({ game }: { game: Game }) {
  const items: { id: ControlMode; name: string; hint: string }[] = [
    { id: "full", name: "Руль", hint: "Полное управление" },
    { id: "turns", name: "Повороты", hint: "Машина едет сама" },
  ];
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((m) => (
        <button key={m.id} onClick={() => game.setControl(m.id)} className={`rounded-xl px-3 py-2 text-left ring-1 transition ${game.control === m.id ? "bg-white/10 ring-amber-400" : "ring-white/10 hover:bg-white/5"}`}>
          <div className="text-sm font-semibold">{m.name}</div>
          <div className="text-[11px] text-slate-400">{m.hint}</div>
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState("");
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const [confirmNew, setConfirmNew] = useState(false);
  const [help, setHelp] = useState(false);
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

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#0b0d12] font-sans">
      <div ref={host} className="absolute inset-0" />
      {(error || game?.error) && <div className="absolute inset-0 z-40 flex items-center justify-center p-6 text-center text-white">{error || game?.error}</div>}

      {playing && (
        <>
          <Phone game={game} />
          <LevelBadge game={game} />
          <Hud game={game} touch={touch} />
          <Chat game={game} touch={touch} />
          {game.shopOpen && <Shop game={game} />}
          {game.dialog && game.mode === "play" && <Dialog game={game} />}
          {game.garageOpen && <Garage game={game} />}
          {game.news && <NewsBroadcast game={game} />}
        </>
      )}

      {game?.mode === "paused" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b0d12]/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[#10131a] p-6 text-white ring-1 ring-white/10">
            <h2 className="text-lg font-semibold">Пауза</h2>
            <ControlSwitch game={game} />
            <dl className="space-y-1 text-[11px]">
              {KEYS.map(([k, v]) => (
                <div key={k} className="flex gap-3"><dt className="w-28 shrink-0 font-semibold text-slate-300">{k}</dt><dd className="text-slate-500">{v}</dd></div>
              ))}
            </dl>
            <button onClick={() => game.togglePause()} className="w-full rounded-xl bg-amber-400 py-2.5 font-semibold text-[#14161b]">Продолжить</button>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <button onClick={() => { game.audio.setMuted(!game.audio.muted); game.emit(); }} className="rounded-xl py-2 ring-1 ring-white/10 hover:bg-white/5">
                Звук: {game.audio.muted ? "выкл" : "вкл"}
              </button>
              <button onClick={() => game.toMenu()} className="rounded-xl py-2 ring-1 ring-white/10 hover:bg-white/5">В меню</button>
            </div>
          </div>
        </div>
      )}

      {(!game || !game.ready || game.mode === "menu") && !error && (
        <div className="absolute inset-0 z-30 flex overflow-y-auto bg-gradient-to-r from-[#0b0d12] via-[#0b0d12]/75 to-transparent text-white">
          <div className="my-auto w-full max-w-md px-7 py-8 sm:pl-16">
            <h1 className="text-7xl font-extralight tracking-tight sm:text-8xl">Driver<span className="text-amber-400">.</span></h1>
            <div className="mb-10 mt-1 text-xs uppercase tracking-[.35em] text-slate-500">такси · город · своё дело</div>
            {!game?.ready ? (
              <div className="flex items-center gap-3 text-sm text-slate-400">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-amber-400" /> Строим город…
              </div>
            ) : (
              <div className="max-w-xs space-y-3">
                <button onClick={() => game.start(false)} className="w-full rounded-xl bg-amber-400 py-3.5 font-semibold text-[#14161b] transition hover:bg-amber-300">
                  {game.save.school ? "Продолжить" : "Начать с автошколы"}
                </button>
                <ControlSwitch game={game} />
                <div className="rounded-xl px-3 py-2 ring-1 ring-white/10">
                  <div className="mb-1 text-[11px] text-slate-400">Озвучка диалогов</div>
                  <div className="grid grid-cols-2 gap-1 text-xs font-semibold">
                    {([["system", "Системная"], ["off", "Выкл"]] as const).map(([id, name]) => (
                      <button key={id} onClick={() => { game.voice.setMode(id); game.emit(); }} className={`rounded-lg py-1 ${game.voice.mode === id ? "bg-amber-400 text-[#14161b]" : "bg-white/[.06]"}`}>{name}</button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-between pt-2 text-xs text-slate-400">
                  {game.hasSave ? (
                    <button onClick={() => (confirmNew ? (setConfirmNew(false), game.start(true)) : setConfirmNew(true))} className="hover:text-white">
                      {confirmNew ? "Точно стереть прогресс?" : "Новая игра"}
                    </button>
                  ) : <span />}
                  <button onClick={() => setHelp(!help)} className="hover:text-white">Клавиши</button>
                </div>
                {help && (
                  <dl className="space-y-1 pt-1 text-[11px]">
                    {KEYS.map(([k, v]) => (
                      <div key={k} className="flex gap-3"><dt className="w-28 shrink-0 font-semibold text-slate-300">{k}</dt><dd className="text-slate-500">{v}</dd></div>
                    ))}
                  </dl>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
