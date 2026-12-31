// Мини-радио внизу по центру: назад, обложка с названием трека, вперёд.
import type { Game } from "../game/engine";

export default function Radio({ game }: { game: Game }) {
  const a = game.audio;
  const st = a.stations[a.station];
  const n = a.stations.length;
  const act = (fn: () => void) => (e: { currentTarget: HTMLButtonElement }) => {
    fn();
    e.currentTarget.blur();
    game.emit();
  };
  const side = "flex w-9 items-center justify-center text-white/70 transition hover:bg-white hover:text-black";
  return (
    <div className="absolute bottom-3 left-1/2 [@media(pointer:coarse)]:!bottom-24 z-10 flex h-11 w-[270px] -translate-x-1/2 items-stretch border border-white/10 bg-black/55 text-white backdrop-blur-md max-[900px]:bottom-1 max-[900px]:w-[220px]">
      <button title="Предыдущая станция" className={side} onClick={act(() => a.tune((a.station + n - 1) % n))}>
        <span className="fz-chevron -rotate-[135deg]" />
      </button>
      <button title={a.playing ? "Выключить радио (M)" : "Включить радио (M)"} onClick={act(() => a.toggle())} className="group flex min-w-0 flex-1 items-center gap-2 px-1 text-left hover:bg-white/10">
        {/* обложка: полосы эквалайзера */}
        <span className="flex h-8 w-8 shrink-0 items-end justify-center gap-[2px] border border-white/15 bg-black p-1">
          {[10, 20, 14, 18].map((h, i) => (
            <span key={i} className={`w-[3px] bg-white ${a.playing ? "animate-pulse" : "opacity-25"}`} style={{ height: a.playing ? h : 4, animationDelay: `${i * 0.17}s` }} />
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12px] font-bold leading-tight">{a.playing ? a.nowPlaying : "Радио выключено"}</span>
          <span className="block truncate text-[10px] uppercase tracking-wider text-neutral-400">{st?.name} · {st?.freq} FM</span>
        </span>
      </button>
      <button title="Следующая станция (N)" className={side} onClick={act(() => a.tune((a.station + 1) % n))}>
        <span className="fz-chevron rotate-45" />
      </button>
    </div>
  );
}
