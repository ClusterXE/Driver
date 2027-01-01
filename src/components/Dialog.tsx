import type { Game } from "../game/engine";
import { Scroll } from "./Scroll";

/** Окно разговора с выбором ответа: поддержка, вызовы на задания, развязки расследований */
export default function Dialog({ game }: { game: Game }) {
  const d = game.dialog!;
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0d0d0d]/60 p-3 text-white backdrop-blur-sm">
      <div className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-3xl bg-[#131313] shadow-2xl ring-1 ring-white/10">
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <span className="h-10 w-1.5 bg-white" />
          <b className="text-sm">{d.title}</b>
        </header>
        <Scroll className="max-h-[52vh] shrink">
        <div className="flex flex-col gap-2 p-4 text-[13px] leading-snug">
          {d.lines.map((l, i) =>
            l.from === "sys" ? (
              <div key={i} className="self-center rounded-lg bg-white/[.05] px-3 py-1.5 text-center text-[12px] text-accent-200">{l.text}</div>
            ) : (
              <div key={i} className={`max-w-[88%] rounded-2xl px-3 py-2 ${l.from === "me" ? "self-end rounded-br-sm bg-blue-500" : "self-start rounded-bl-sm bg-white/[.08]"}`}>{l.text}</div>
            ),
          )}
        </div>
        </Scroll>
        <div className="flex shrink-0 flex-col gap-1.5 border-t border-white/10 p-3">
          {d.options.map((o, i) => (
            <button key={o.label} onClick={(e) => { e.currentTarget.blur(); game.pickDialog(i); }} className="flex items-center gap-2 rounded-xl bg-white/[.05] px-3 py-2 text-left text-[12px] ring-1 ring-inset ring-white/10 hover:bg-white/10">
              <kbd className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-white/10 text-[10px] font-bold">{i + 1}</kbd>
              {o.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
