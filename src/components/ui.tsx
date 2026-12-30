import type { ReactNode } from "react";

export const money = (v: number) => Math.round(v).toLocaleString("ru-RU") + " ₽";
export const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;

const PATHS: Record<string, ReactNode> = {
  orders: <path d="M4 7h16M4 12h16M4 17h10" />,
  quests: <path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z" />,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4-7 8-7s7 2 8 7" /></>,
  nav: <path d="M12 3l7 17-7-4-7 4z" />,
  radio: <><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></>,
  biz: <><path d="M4 20V9l8-5 8 5v11" /><path d="M9 20v-6h6v6" /></>,
  left: <path d="M9 20v-8a3 3 0 013-3h7M9 20M13 4L8 9l5 5" transform="translate(-1 0)" />,
  right: <path d="M15 20v-8a3 3 0 00-3-3H5M11 4l5 5-5 5" transform="translate(1 0)" />,
  straight: <path d="M12 21V4M6 10l6-6 6 6" />,
  uturn: <path d="M7 21V10a5 5 0 0110 0v7M13 13l4 4 4-4" />,
  arrive: <><path d="M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  layers: <path d="M12 4l9 5-9 5-9-5zM3 14l9 5 9-5" />,
  fuel: <path d="M5 21V5a2 2 0 012-2h5a2 2 0 012 2v16M4 21h11M5 10h9M14 8h2l3 3v7a1.5 1.5 0 01-3 0v-4h-2" />,
  wrench: <path d="M14 6a4 4 0 005 5l-8 8a2.1 2.1 0 01-3-3l8-8zM14 6a4 4 0 015-2l-3 3 1 3 3-1" />,
  play: <path d="M7 4l13 8-13 8z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  next: <path d="M5 5l10 7-10 7zM18 5v14" />,
};

export function Icon({ name, size = 18, className = "" }: { name: string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {PATHS[name]}
    </svg>
  );
}

export function Btn({ onClick, children, tone = "ghost", disabled, className = "", title }: {
  onClick: () => void; children: ReactNode; tone?: "ghost" | "accent" | "good" | "bad"; disabled?: boolean; className?: string; title?: string;
}) {
  const tones = {
    ghost: "bg-white/[.06] hover:bg-white/[.12] text-slate-100 ring-1 ring-inset ring-white/10",
    accent: "bg-amber-400 hover:bg-amber-300 text-[#14161b]",
    good: "bg-emerald-400/15 hover:bg-emerald-400/25 text-emerald-300 ring-1 ring-inset ring-emerald-400/30",
    bad: "bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 ring-1 ring-inset ring-rose-400/25",
  };
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={(e) => { onClick(); e.currentTarget.blur(); }}
      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 disabled:pointer-events-none disabled:opacity-35 ${tones[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

export const Stars = ({ n }: { n: number }) => (
  <span className="tracking-widest text-amber-400">
    {"★".repeat(Math.round(n))}
    <span className="text-white/15">{"★".repeat(5 - Math.round(n))}</span>
  </span>
);
