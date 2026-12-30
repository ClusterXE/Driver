// Уровень таксиста сверху по центру: число в круге с кольцом опыта.
import type { Game } from "../game/engine";
import { levelInfo } from "../game/progress";

export default function LevelBadge({ game }: { game: Game }) {
  const info = levelInfo(game.save, game.rating);
  const R = 19;
  const L = 2 * Math.PI * R;
  const chip = "w-[116px] truncate rounded-full bg-[#10131a]/90 px-2.5 py-0.5 text-[10px] font-semibold ring-1 ring-white/10";
  return (
    <button onClick={(e) => { game.setTab("profile"); e.currentTarget.blur(); }} title="Подробнее об уровне"
      className="absolute left-1/2 top-1 z-20 flex -translate-x-1/2 items-center text-white [@media(max-height:560px)]:origin-top [@media(max-height:560px)]:scale-75">
      <span className={`${chip} -mr-2 pr-3 text-right`}>{info.title}</span>
      <span className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#10131a] shadow-lg">
        <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90">
          <circle cx="24" cy="24" r={R} fill="none" stroke="#ffffff1f" strokeWidth="4" />
          <circle cx="24" cy="24" r={R} fill="none" stroke={info.blocked ? "#fb7185" : "#e11d48"} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${L * info.progress} ${L}`} />
        </svg>
        <b className="text-lg tabular-nums leading-none">{info.level}</b>
      </span>
      <span className={`${chip} -ml-2 pl-3 text-left tabular-nums ${info.blocked ? "text-rose-300" : "text-slate-300"}`}>
        {info.blocked ? `нужен ★ ${info.blocked}` : info.max ? "максимум" : `${info.xp}/${info.need} XP`}
      </span>
    </button>
  );
}
