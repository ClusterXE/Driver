// Приборы в духе Forza Motorsport: навигатор слева внизу, тахометр и состояние машины справа внизу.
import { useState } from "react";
import type { Game } from "../game/engine";
import { NODES, lightState } from "../game/map";
import MapView from "./MapView";

const MANEUVER = { left: "Налево", right: "Направо", straight: "Прямо", uturn: "Разворот", arrive: "Прибытие" };

/** что сейчас ограничивает движение */
function restrictions(game: Game) {
  const out: string[] = [];
  const pl = game.player;
  const hx = Math.sin(pl.h);
  const hz = Math.cos(pl.h);
  const alongX = Math.abs(hx) > Math.abs(hz);
  // ближайший светофор по курсу
  let light: { d: number; s: string } | null = null;
  for (const n of NODES) {
    if (!n.signal) continue;
    const ahead = (n.x - pl.x) * hx + (n.z - pl.z) * hz;
    const lat = Math.abs((n.x - pl.x) * hz - (n.z - pl.z) * hx);
    if (ahead > 4 && ahead < 45 && lat < 6 && (!light || ahead < light.d)) light = { d: ahead, s: lightState(game.clockTime, n.id, alongX).s };
  }
  if (light) out.push(`${light.s === "g" ? "Зелёный" : light.s === "y" ? "Жёлтый" : "Красный"} ${Math.round(light.d)} м`);
  if (game.traffic.crossingAhead(pl.x, pl.z, pl.h) < 40) out.push("Переезд закрыт");
  const jam = game.incidents.affecting(pl.x, pl.z, pl.h);
  if (jam) out.push(jam.title.split(" ")[0]);
  if (game.offroad) out.push("Вне дороги");
  if (game.weather === "rain" || game.weather === "storm") out.push("Мокро");
  if (game.weather === "snow") out.push("Гололёд");
  if (game.weather === "fog") out.push("Туман");
  if (game.special?.phase) out.push("Фазовый режим");
  if (game.heat > 5 || game.wanted) out.push(game.wanted ? "Розыск" : `Внимание полиции ${Math.round(game.heat)}%`);
  return out.slice(0, 3);
}

function Meter({ label, value, blink }: { label: string; value: number; blink?: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-11 text-[9px] font-bold uppercase tracking-wider text-neutral-400">{label}</span>
      <div className="flex flex-1 gap-[2px]">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className={`h-[6px] flex-1 -skew-x-12 ${i < Math.ceil((Math.min(100, value) / 100) * 12) ? "bg-white" : "bg-white/15"} ${blink ? "animate-pulse" : ""}`} />
        ))}
      </div>
    </div>
  );
}

const A0 = 140;
const A1 = 400;
const arc = (from: number, to: number, r: number) => {
  const p = (a: number) => `${100 + r * Math.cos((a * Math.PI) / 180)} ${100 + r * Math.sin((a * Math.PI) / 180)}`;
  return `M ${p(from)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
};

function Speedo({ game }: { game: Game }) {
  const kmh = game.kmh;
  const reverse = game.player.speed < -0.5;
  const gear = reverse ? "R" : kmh < 1 ? "N" : String(Math.min(6, Math.floor(kmh / 26) + 1));
  const rpm = kmh < 1 ? 0.1 : reverse ? Math.min(1, kmh / 24) : Math.min(1, 0.22 + ((kmh % 26) / 26) * 0.7 + (game.boosting ? 0.1 : 0));
  const limit = game.speedLimit;
  const over = !game.special && kmh > limit + 9;
  return (
    <div className="relative h-[150px] w-[200px]">
      <svg viewBox="0 0 200 170" className="absolute inset-0 h-full w-full">
        <path d={arc(A0, A1, 82)} fill="none" stroke="rgba(0,0,0,.55)" strokeWidth="20" />
        <path d={arc(A0, A1, 88)} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="2" />
        <path d={arc(A0, A0 + (A1 - A0) * rpm, 82)} fill="none" stroke="#fff" strokeWidth="9" />
        <path d={arc(A1 - 36, A1, 88)} fill="none" stroke="#fff" strokeWidth="5" />
        {Array.from({ length: 10 }, (_, i) => {
          const a = ((A0 + ((A1 - A0) * i) / 9) * Math.PI) / 180;
          return (
            <g key={i}>
              <line x1={100 + 72 * Math.cos(a)} y1={100 + 72 * Math.sin(a)} x2={100 + 77 * Math.cos(a)} y2={100 + 77 * Math.sin(a)} stroke="#fff" strokeWidth="2" />
              <text x={100 + 62 * Math.cos(a)} y={103.5 + 62 * Math.sin(a)} textAnchor="middle" fontSize="9" fontWeight="700" fill="#b5b5b5">{i}</text>
            </g>
          );
        })}
      </svg>
      <div className="absolute inset-x-0 top-[50px] text-center text-white [text-shadow:0_1px_6px_#000]">
        <div className="text-[44px] font-bold leading-none tabular-nums">{kmh}</div>
        <div className="text-[10px] font-bold tracking-[.25em] text-neutral-300">КМ/Ч</div>
      </div>
      <div className="absolute bottom-1 left-1/2 flex h-8 w-8 -translate-x-1/2 items-center justify-center bg-white text-xl font-bold text-black">{gear}</div>
      <div title="Ограничение скорости" className={`absolute bottom-1 right-0 border-2 px-1.5 text-center ${over ? "animate-pulse border-white bg-white text-black" : "border-white/70 bg-black/70 text-white"}`}>
        <div className="text-[8px] font-bold tracking-widest">ЛИМИТ</div>
        <div className="text-base font-bold leading-none">{limit}</div>
      </div>
    </div>
  );
}

export default function Dashboard({ game, touch }: { game: Game; touch: boolean }) {
  const [overview, setOverview] = useState(false);
  const { save } = game;
  const t = game.target;
  const m = game.maneuver;
  const dist = game.route?.length ?? 0;
  const eta = Math.max(1, Math.round(dist / 10));
  const jams = Math.min(10, game.incidents.list.length + (game.incidents.intensity > 1.2 ? 3 : 0));
  const tags = restrictions(game);
  return (
    <>
      {/* навигатор */}
      <div className={`fz-panel absolute z-10 w-[252px] ${touch ? "left-1 top-[150px] origin-top-left scale-75" : "bottom-3 left-3 max-[900px]:bottom-14 max-[900px]:left-1 max-[900px]:origin-bottom-left max-[900px]:scale-[.68] [@media(max-height:560px)]:origin-bottom-left [@media(max-height:560px)]:scale-[.72]"}`}>
        <div className="relative h-[142px]">
          <MapView game={game} overview={overview} />
          {t && m && (
            <div className="absolute left-1 top-1 flex max-w-[92%] items-stretch bg-black/90">
              <div className="flex w-14 flex-col items-center justify-center bg-white px-1 text-black">
                <b className="text-[15px] leading-none tabular-nums">{Math.max(0, Math.round(m.dist / 5) * 5)}</b>
                <span className="text-[8px] font-bold">МЕТРОВ</span>
              </div>
              <div className="min-w-0 px-2 py-0.5">
                <div className="fz-title text-[13px]">{MANEUVER[m.kind]}</div>
                <div className="truncate text-[10px] text-neutral-400">{m.street}</div>
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 px-2 py-1 text-[11px]">
          {t ? (
            <>
              <b className="tabular-nums">{eta < 60 ? `${eta} с` : `${Math.floor(eta / 60)}:${String(eta % 60).padStart(2, "0")}`}</b>
              <span className="tabular-nums text-neutral-400">{Math.round(dist)} м</span>
              <span className="min-w-0 flex-1 truncate text-right text-neutral-300">{t.name}</span>
            </>
          ) : (
            <span className="text-neutral-300">Пробки {jams}/10</span>
          )}
        </div>
        <button onClick={(e) => { setOverview(!overview); e.currentTarget.blur(); }} className="block w-full border-t border-white/10 py-0.5 text-[10px] font-bold uppercase tracking-widest text-neutral-400 hover:bg-white hover:text-black">
          {overview ? "Карта по курсу" : "Вся карта"}
        </button>
      </div>

      {/* тахометр и состояние */}
      <div className={`pointer-events-none absolute z-10 flex w-[200px] flex-col items-center ${touch ? "right-1 top-[300px] origin-top-right scale-[.6]" : "bottom-3 right-3 max-[900px]:bottom-14 max-[900px]:right-1 max-[900px]:origin-bottom-right max-[900px]:scale-[.68] [@media(max-height:560px)]:origin-bottom-right [@media(max-height:560px)]:scale-[.68]"}`}>
        {tags.length > 0 && (
          <div className="mb-1 flex flex-wrap justify-center gap-1">
            {tags.map((r) => <span key={r} className="whitespace-nowrap border border-white/20 bg-black/75 px-1.5 text-[10px] font-bold uppercase text-white">{r}</span>)}
          </div>
        )}
        <Speedo game={game} />
        <div className="fz-panel w-full space-y-0.5 px-2 py-1">
          <Meter label="Топливо" value={save.fuel} blink={save.fuel < 20} />
          <Meter label="Кузов" value={save.health} blink={save.health < 25} />
          <Meter label="Нитро" value={(game.nitro / game.nitroCap) * 100} />
        </div>
        {!touch && (
          <button
            title="Удерживайте: дрифт с дымом (F)"
            className="pointer-events-auto mt-1 w-full border border-white/25 bg-neutral-800 py-1 text-[12px] font-bold uppercase tracking-widest text-white"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); if (game.control === "turns") game.setControl("full"); game.setKey("KeyF", true); }}
            onPointerUp={(e) => { game.setKey("KeyF", false); e.currentTarget.blur(); }}
            onPointerCancel={() => game.setKey("KeyF", false)}
          >
            Дрифт · F
          </button>
        )}
      </div>
    </>
  );
}
