// Приборка слева внизу: компактный навигатор, скорость, ограничения и состояние машины.
import { useState } from "react";
import type { Game } from "../game/engine";
import { NODES, lightState } from "../game/map";
import MapView from "./MapView";
import { Icon } from "./ui";

const MANEUVER = { left: "Налево", right: "Направо", straight: "Прямо", uturn: "Разворот", arrive: "Прибытие" };

function Bar({ icon, value, color }: { icon: string; value: number; color?: string }) {
  return (
    <div className="flex items-center gap-1 text-slate-400">
      {icon === "N" ? <span className="w-[11px] text-center text-[9px] font-black text-sky-300">N</span> : <Icon name={icon} size={11} />}
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full ${color ?? (value < 25 ? "animate-pulse bg-rose-400" : value < 55 ? "bg-amber-400" : "bg-emerald-400")}`} style={{ width: `${Math.min(100, value)}%` }} />
      </div>
    </div>
  );
}

/** что сейчас ограничивает движение */
function restrictions(game: Game) {
  const out: { text: string; tone: string }[] = [];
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
  if (light) out.push({ text: `${light.s === "g" ? "🟢" : light.s === "y" ? "🟡" : "🔴"} ${Math.round(light.d)} м`, tone: light.s === "r" ? "bg-rose-500/25 text-rose-200" : "bg-white/10" });
  if (game.traffic.crossingAhead(pl.x, pl.z, pl.h) < 40) out.push({ text: "🚂 переезд закрыт", tone: "bg-rose-500/25 text-rose-200" });
  const jam = game.incidents.affecting(pl.x, pl.z, pl.h);
  if (jam) out.push({ text: `${jam.icon} ${jam.title.split(" ")[0]}`, tone: "bg-orange-500/25 text-orange-200" });
  if (game.offroad) out.push({ text: "вне дороги", tone: "bg-orange-500/25 text-orange-200" });
  if (game.weather === "rain" || game.weather === "storm") out.push({ text: "мокро", tone: "bg-sky-500/20 text-sky-200" });
  if (game.weather === "snow") out.push({ text: "гололёд", tone: "bg-sky-500/20 text-sky-200" });
  if (game.weather === "fog") out.push({ text: "туман", tone: "bg-slate-500/30" });
  if (game.special?.phase) out.push({ text: "👻 фазовый режим", tone: "bg-violet-500/30 text-violet-200" });
  return out.slice(0, 3);
}

export default function Dashboard({ game, touch }: { game: Game; touch: boolean }) {
  const [overview, setOverview] = useState(false);
  const { save } = game;
  const t = game.target;
  const m = game.maneuver;
  const dist = game.route?.length ?? 0;
  const eta = Math.max(1, Math.round(dist / 10));
  const limit = game.speedLimit;
  const over = !game.special && game.kmh > limit + 9;
  const jams = Math.min(10, game.incidents.list.length + (game.incidents.intensity > 1.2 ? 3 : 0));
  return (
    <div
      className={`absolute z-10 w-[286px] max-w-[calc(100vw-16px)] overflow-hidden rounded-2xl bg-[#10131a]/94 text-white shadow-2xl ring-1 ring-white/10 ${
        touch ? "left-1 top-[190px] origin-top-left scale-75" : "bottom-3 left-3 [@media(max-height:560px)]:bottom-1 [@media(max-height:560px)]:left-1 [@media(max-height:560px)]:origin-bottom-left [@media(max-height:560px)]:scale-[.72]"
      }`}
    >
      <div className="relative h-[124px]">
        <MapView game={game} overview={overview} />
        {t && m && (
          <div className="absolute left-1 top-1 flex max-w-[82%] items-stretch overflow-hidden rounded-lg bg-[#10131a]/95 ring-1 ring-white/10">
            <div className="flex w-7 items-center justify-center bg-blue-500"><Icon name={m.kind} size={17} /></div>
            <div className="min-w-0 px-1.5 py-0.5">
              <div className="text-[12px] font-bold leading-tight tabular-nums">{Math.max(0, Math.round(m.dist / 5) * 5)} м</div>
              <div className="truncate text-[9px] text-slate-400">{MANEUVER[m.kind]} · {m.street}</div>
            </div>
          </div>
        )}
        <div className="absolute right-1 top-1 flex flex-col gap-1">
          {[
            { icon: overview ? "nav" : "layers", on: overview, act: () => setOverview(!overview), title: "Вид карты" },
            { icon: "fuel", on: game.navStation, act: () => game.toggleStationNav(), title: "Маршрут на АЗС" },
            { icon: "biz", on: game.navGarage, act: () => game.toggleGarageNav(), title: "Маршрут в гараж" },
          ].map((b) => (
            <button key={b.title} title={b.title} onClick={(e) => { b.act(); e.currentTarget.blur(); }}
              className={`flex h-5 w-5 items-center justify-center rounded-md ring-1 ring-white/10 ${b.on ? "bg-amber-400 text-[#14161b]" : "bg-[#10131a]/90 text-slate-200"}`}>
              <Icon name={b.icon} size={12} />
            </button>
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-[#10131a]/90 px-2 text-[9px]">
          {t ? (
            <>
              <b className="text-[11px] tabular-nums text-emerald-300">{eta < 60 ? `${eta} с` : `${Math.floor(eta / 60)}:${String(eta % 60).padStart(2, "0")}`}</b>
              <span className="tabular-nums text-slate-400">{Math.round(dist)} м</span>
              <span className="min-w-0 flex-1 truncate text-right text-slate-300">{t.name}</span>
            </>
          ) : (
            <span className="text-slate-400">Свободная езда · пробки {jams}/10</span>
          )}
        </div>
      </div>

      <div className="space-y-1 p-2">
        <div className="flex items-center gap-2">
          <span className={`w-12 text-right text-3xl font-bold leading-none tabular-nums ${over ? "text-rose-400" : ""}`}>{game.kmh}</span>
          <span className="text-[8px] leading-tight text-slate-500">км/ч</span>
          <span title="Ограничение скорости" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[3px] border-rose-500 bg-white text-[10px] font-bold text-[#14161b] ${over ? "animate-pulse" : ""}`}>{limit}</span>
          <div className="min-w-0 flex-1 space-y-1">
            <Bar icon="fuel" value={save.fuel} />
            <Bar icon="wrench" value={save.health} />
            <Bar icon="N" value={(game.nitro / game.nitroCap) * 100} color={game.boosting ? "bg-orange-400" : "bg-sky-400"} />
          </div>
        </div>
        <div className="flex h-4 gap-1 overflow-hidden text-[9px] font-semibold">
          {restrictions(game).map((r) => <span key={r.text} className={`whitespace-nowrap rounded px-1.5 leading-4 ${r.tone}`}>{r.text}</span>)}
          {(game.heat > 5 || game.wanted) && <span className="whitespace-nowrap rounded bg-rose-500/30 px-1.5 leading-4 text-rose-200">🚓 {game.wanted ? "розыск" : `${Math.round(game.heat)}%`}</span>}
        </div>
      </div>
    </div>
  );
}
