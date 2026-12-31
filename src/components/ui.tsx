import type { ReactNode } from "react";

export const money = (v: number) => Math.round(v).toLocaleString("ru-RU") + " ₽";
export const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;

export function Btn({ onClick, children, tone = "ghost", disabled, className = "", title }: {
  onClick: () => void; children: ReactNode; tone?: "ghost" | "accent" | "good" | "bad"; disabled?: boolean; className?: string; title?: string;
}) {
  const tones = {
    ghost: "bg-white/[.07] text-white border-white/10 hover:bg-white hover:text-black",
    accent: "bg-white text-black border-white hover:bg-neutral-300",
    good: "bg-white/20 text-white border-white/50 hover:bg-white hover:text-black",
    bad: "bg-black text-neutral-400 border-white/15 hover:bg-neutral-800 hover:text-white",
  };
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={(e) => { onClick(); e.currentTarget.blur(); }}
      className={`border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide transition active:scale-95 disabled:pointer-events-none disabled:opacity-35 ${tones[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

/** оценка пятью плоскими делениями */
export const Stars = ({ n }: { n: number }) => (
  <span className="inline-flex items-center gap-[3px] align-middle" title={`Оценка ${Math.round(n)} из 5`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <span key={i} className={`h-3 w-2 -skew-x-12 ${i <= Math.round(n) ? "bg-current" : "bg-current opacity-20"}`} />
    ))}
  </span>
);
