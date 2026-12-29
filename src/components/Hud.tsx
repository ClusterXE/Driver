import type { Game } from "../game/engine";

function Gauge({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-5">{label}</span>
      <div className="h-2 w-24 overflow-hidden rounded-full bg-white/15">
        <div className={`h-full ${value < 25 ? "animate-pulse bg-rose-500" : value < 55 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${value}%` }} />
      </div>
      <span className="w-9 text-right tabular-nums">{Math.round(value)}%</span>
    </div>
  );
}

function Hold({ game, code, children, className = "" }: { game: Game; code: string; children: string; className?: string }) {
  return (
    <button
      className={`h-16 w-16 touch-none select-none rounded-full border border-white/20 bg-slate-900/60 text-2xl text-white active:bg-amber-400 ${className}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); game.setKey(code, true); }}
      onPointerUp={() => game.setKey(code, false)}
      onPointerCancel={() => game.setKey(code, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

export default function Hud({ game, touch }: { game: Game; touch: boolean }) {
  const { save } = game;
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-[270px] z-10 flex flex-col items-center gap-1 px-3">
        {game.toasts.map((t) => (
          <div key={t.id} className={`rounded-full px-3 py-1 text-center text-xs font-bold text-white shadow-lg ${t.tone === "good" ? "bg-emerald-600/90" : t.tone === "bad" ? "bg-rose-600/90" : "bg-slate-900/80"}`}>
            {t.text}
          </div>
        ))}
        {game.speech && game.ride && (
          <div className="mt-1 rounded-2xl rounded-bl-none bg-white px-3 py-1.5 text-sm text-slate-900 shadow-xl">
            💬 <b>{game.ride.order.name}:</b> {game.speech}
          </div>
        )}
      </div>

      <div className={`absolute z-10 rounded-2xl bg-slate-950/75 p-3 text-white backdrop-blur ${touch ? "right-2 top-[270px]" : "bottom-3 left-3"}`}>
        <div className="mb-1 flex items-baseline gap-1">
          <span className={`text-4xl font-black tabular-nums ${game.kmh > 62 ? "text-rose-400" : ""}`}>{game.kmh}</span>
          <span className="text-xs text-slate-400">км/ч</span>
          <span className="ml-auto rounded-full border-2 border-rose-500 bg-white px-1.5 text-xs font-black text-slate-900">60</span>
        </div>
        <Gauge label="⛽" value={save.fuel} />
        <Gauge label="🔧" value={save.health} />
        {save.fuel <= 0 && (
          <button onClick={() => game.emergencyFuel()} className="mt-1 w-full rounded-lg bg-rose-600 py-1 text-xs font-bold">Вызвать техпомощь (600 ₽)</button>
        )}
      </div>

      {touch ? (
        <>
          <div className="absolute bottom-4 left-3 z-20 flex gap-2">
            <Hold game={game} code="KeyA">◀</Hold>
            <Hold game={game} code="KeyD">▶</Hold>
          </div>
          <div className="absolute bottom-4 right-3 z-20 flex items-end gap-2">
            <Hold game={game} code="KeyS">▼</Hold>
            <Hold game={game} code="KeyW" className="!h-20 !w-20">▲</Hold>
          </div>
          <button onClick={() => game.togglePause()} className="absolute left-2 top-[270px] z-20 rounded-lg bg-slate-900/70 px-3 py-1 text-white">⏸</button>
        </>
      ) : (
        <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2 rounded-xl bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300 backdrop-blur">
          <span>WASD/←↑↓→ — езда · Пробел — ручник · H — сигнал · C — камера · 1–4 — приложения · Esc — пауза</span>
          <button onClick={(e) => { game.togglePause(); e.currentTarget.blur(); }} className="rounded bg-slate-700 px-2 py-0.5 text-white">⏸</button>
        </div>
      )}
    </>
  );
}
