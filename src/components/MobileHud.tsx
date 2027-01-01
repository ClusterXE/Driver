// Мобильный HUD: компактный навигатор, приборка с радио и кнопки под большие пальцы.
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Game } from "../game/engine";
import { MANEUVER, restrictions } from "./Dashboard";
import MapView from "./MapView";

export function MobileNav({ game }: { game: Game }) {
  const [overview, setOverview] = useState(false);
  const t = game.target;
  const m = game.maneuver;
  const dist = Math.round(game.route?.length ?? 0);
  return (
    <div data-ui="nav" className="fz-panel absolute z-10 flex flex-col">
      <button className="relative min-h-0 flex-1" onClick={() => setOverview(!overview)} aria-label="Масштаб карты" data-card>
        <div className="pointer-events-none absolute inset-0"><MapView game={game} overview={overview} /></div>
        {t && m && (
          <div className="absolute left-0 top-0 flex items-center gap-1 bg-black/90 pr-1.5 text-left">
            <b className="bg-white px-1 text-[12px] tabular-nums text-black">{Math.max(0, Math.round(m.dist / 5) * 5)} м</b>
            <span className="text-[10px] font-bold uppercase">{MANEUVER[m.kind]}</span>
          </div>
        )}
      </button>
      <div className="truncate px-1.5 py-0.5 text-[10px]">{t ? <><b className="tabular-nums">{dist} м</b> · {t.name}</> : "Навигатор"}</div>
    </div>
  );
}

function Bar({ label, value, low }: { label: string; value: number; low: number }) {
  return (
    <div className="flex items-center gap-1">
      <span className="w-9 text-[8px] font-bold uppercase text-neutral-400">{label}</span>
      <span className="h-[5px] flex-1 bg-white/15"><span className={`block h-full bg-white ${value < low ? "animate-pulse" : ""}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></span>
    </div>
  );
}

export function MobileDash({ game }: { game: Game }) {
  const a = game.audio;
  const n = a.stations.length;
  const act = (fn: () => void) => () => { fn(); game.emit(); };
  const over = !game.special && game.kmh > game.speedLimit + 9;
  const tag = restrictions(game)[0];
  const radio = "flex h-10 flex-1 items-center justify-center border border-white/15 bg-black/60 text-white";
  return (
    <div data-ui="dash" className="fz-panel absolute z-10 px-1.5 py-1">
      <div className="flex items-end justify-between">
        <span><b data-testid="speed" className="text-[26px] leading-none tabular-nums">{game.kmh}</b> <span className="text-[8px] font-bold text-neutral-400">КМ/Ч</span></span>
        <span className={`border px-1 text-[11px] font-bold tabular-nums ${over ? "animate-pulse border-white bg-white text-black" : "border-white/50"}`}>{game.speedLimit}</span>
      </div>
      <div className="space-y-px">
        <Bar label="Бак" value={game.save.fuel} low={20} />
        <Bar label="Кузов" value={game.save.health} low={25} />
        <Bar label="Нитро" value={(game.nitro / game.nitroCap) * 100} low={0} />
      </div>
      {tag && <div className="truncate text-center text-[9px] font-bold uppercase text-neutral-300">{tag}</div>}
      <div data-ui="radio" className="mt-1 flex gap-px">
        <button aria-label="Предыдущая станция" className={radio} onClick={act(() => a.tune((a.station + n - 1) % n))}><span className="fz-chevron -rotate-[135deg]" /></button>
        <button aria-label="Радио" aria-pressed={a.playing} className={`${radio} text-[10px] font-bold uppercase`} onClick={act(() => a.toggle())}>{a.playing ? a.stations[a.station].freq : "выкл"}</button>
        <button aria-label="Следующая станция" className={radio} onClick={act(() => a.tune(a.station + 1))}><span className="fz-chevron rotate-45" /></button>
      </div>
    </div>
  );
}

/** кнопка удержания: несколько пальцев сразу, клавиша не «залипает», если кнопка исчезла */
function Hold({ game, code, label, className = "" }: { game: Game; code: string; label: string; className?: string }) {
  const [on, setOn] = useState(false);
  const set = (down: boolean) => {
    setOn(down);
    game.setKey(code, down);
  };
  useEffect(() => () => game.setKey(code, false), [game, code]);
  return (
    <button data-key={code} data-card className={`pad ${on ? "pad-on" : ""} ${className}`}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); set(true); }}
      onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onLostPointerCapture={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}>
      {label}
    </button>
  );
}

/** руль одной площадкой: палец можно перекатывать из стороны в сторону, не отрывая */
function Steer({ game }: { game: Game }) {
  const [side, setSide] = useState(0);
  const pointer = useRef<number | null>(null);
  const apply = (v: number) => {
    setSide(v);
    game.setKey("KeyA", v < 0);
    game.setKey("KeyD", v > 0);
  };
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    apply(e.clientX < r.left + r.width / 2 ? -1 : 1);
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    apply(0);
  };
  useEffect(() => () => { game.setKey("KeyA", false); game.setKey("KeyD", false); }, [game]);
  return (
    <div data-ui="steer" className="absolute z-20 flex touch-none gap-1.5"
      onPointerDown={(e) => { e.preventDefault(); pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); at(e); }}
      onPointerMove={(e) => e.pointerId === pointer.current && at(e)}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={(e) => e.preventDefault()}>
      <div data-key="KeyA" role="button" aria-label="Руль влево" className={`pad pad-big ${side < 0 ? "pad-on" : ""}`}><span className="fz-chevron !h-4 !w-4 -rotate-[135deg]" /></div>
      <div data-key="KeyD" role="button" aria-label="Руль вправо" className={`pad pad-big ${side > 0 ? "pad-on" : ""}`}><span className="fz-chevron !h-4 !w-4 rotate-45" /></div>
    </div>
  );
}

export function TouchControls({ game }: { game: Game }) {
  const turns = game.control === "turns";
  return (
    <>
      <div data-ui="extra" className="absolute z-20 flex gap-1.5">
        <button data-act="horn" className="pad pad-small" onClick={() => game.horn()}>Сигнал</button>
        <button data-act="zoom" className="pad pad-small" onClick={() => game.cycleZoom()}>Камера</button>
      </div>
      {!turns && (
        <>
          <Steer game={game} />
          <div data-ui="pedals" className="absolute z-20 flex flex-col items-end gap-1.5">
            <div className="flex gap-1.5">
              <Hold game={game} code="ShiftLeft" label="Нитро" className="pad-small" />
              <Hold game={game} code="Space" label="Ручник" className="pad-small" />
              <Hold game={game} code="KeyF" label="Дрифт" className="pad-small pad-drift" />
            </div>
            <div className="flex items-end gap-1.5">
              <Hold game={game} code="KeyS" label="Тормоз" className="pad-big" />
              <Hold game={game} code="KeyW" label="Газ" className="pad-big pad-gas" />
            </div>
          </div>
        </>
      )}
    </>
  );
}
