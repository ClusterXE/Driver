import { Scroll } from "./Scroll";
// Стартовый экран: заставка и вкладки «Играть», «Настройки», «Об игре», «Магазин».
import { useRef, useState, type ReactNode } from "react";
import { CHALLENGES, dailyOf } from "../game/challenges";
import { CARS } from "../game/economy";
import type { Game } from "../game/engine";
import Intro from "./Intro";
import MenuShop, { CarShot } from "./MenuShop";
import Settings from "./Settings";
import Wordmark from "./Wordmark";
import { money } from "./ui";

const TABS = [["play", "Играть"], ["settings", "Настройки"], ["about", "Об игре"], ["shop", "Магазин"]] as const;

/** заставка показывается один раз за запуск, а не при каждом выходе в меню */
let introSeen = false;

const ABOUT: [string, string, string][] = [
  ["", "Смена", "Берите заказы в смартфоне, забирайте клиента и везите по навигатору. Плавность, правила и разговор складываются в оценку от 1 до 5 звёзд и чаевые."],
  ["", "Живой город", "Сутки и погода меняют тариф и сцепление. Пробки, аварии, праздники, поезда и очень странные происшествия."],
  ["", "Империя", "Бизнесы, стоянки в районах, наёмные водители, контракты и связки. Всё растёт по уровням."],
  ["", "Спецзадания", "Въезжайте в особняки, бункеры и студии: сцены, погони, привидения, пришельцы и динозавры."],
  ["", "Крыши и челленджи", "Деревянные подъёмы, мосты между домами, канатка и батуты. Три ступени сложности и кубки."],
  ["", "Гараж", "12 машин, покраска, обвес, настройка шасси, мойка, ремонт и мастерство каждой машины."],
];

/** силуэт ночного города и дорога — афиша главной кнопки */
function Skyline() {
  return (
    <svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice" className="pointer-events-none absolute inset-0 h-full w-full transition duration-500 group-hover:scale-105">
      <circle cx="262" cy="80" r="40" fill="#a0a0a0" opacity=".35" />
      {[24, 52, 34, 70, 44, 86, 56, 38, 76, 48, 64, 30].map((h, i) => (
        <g key={i}>
          <rect x={i * 34} y={136 - h} width="30" height={h} fill={i % 2 ? "#121212" : "#0b0b0b"} />
          {Array.from({ length: Math.floor(h / 12) }, (_, k) => <rect key={k} x={i * 34 + 6 + ((i + k) % 3) * 7} y={141 - h + k * 12} width="5" height="5" fill="#dddddd" opacity={(i * 3 + k) % 4 ? 0.75 : 0.15} />)}
        </g>
      ))}
      <path d="M0 136H400V200H0Z" fill="#0d0d0d" />
      <path d="M236 136L168 200H388L262 136Z" fill="#1f1f1f" />
      <path d="M251 140L276 200" stroke="#fff" strokeWidth="3" strokeDasharray="8 9" />
    </svg>
  );
}

function Tile({ children, onClick, className = "" }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button data-card onClick={onClick} className={`group relative flex flex-col justify-end overflow-hidden border-b-4 border-transparent bg-[#181818]/90 p-4 text-left transition hover:-translate-y-0.5 hover:border-accent-500 hover:bg-[#212121] ${className}`}>
      {children}
    </button>
  );
}

export default function Menu({ game }: { game: Game | null }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("play");
  const [confirm, setConfirm] = useState(false);
  const ready = !!game?.ready;
  const [intro, setIntro] = useState(!introSeen);
  const logo = useRef<HTMLDivElement>(null);
  const started = !!game?.hasSave;
  const s = game?.save;
  const car = CARS.find((c) => c.id === s?.car) ?? CARS[0];
  const daily = CHALLENGES.find((c) => c.id === dailyOf(s?.day ?? 1))!;
  return (
    <>
    {intro && !game?.error && <Intro ready={ready} target={logo} onDone={() => { introSeen = true; setIntro(false); }} />}
    <div data-ui="menu" className="absolute inset-0 z-30 bg-[linear-gradient(100deg,rgba(9,9,9,.94)_0%,rgba(9,9,9,.72)_48%,rgba(9,9,9,.88)_100%)] text-white">
    <Scroll className="h-full" resetKey={tab}>
      <header className="menu-head flex shrink-0 flex-wrap items-end gap-x-10 gap-y-2 px-3 pt-3 sm:px-10 sm:pt-5">
        <div ref={logo} className="menu-logo" style={{ visibility: intro ? "hidden" : "visible" }}>
          <Wordmark className="block h-auto w-full" />
        </div>
        <nav className={`menu-fade flex flex-wrap gap-1 ${intro ? "opacity-0" : ""}`}>
          {TABS.map(([id, name]) => (
            <button key={id} data-tab={id} disabled={!ready} onClick={(e) => { setTab(id); e.currentTarget.blur(); }}
              {...(id === "shop" ? { "data-card": true, "data-on": tab === id } : {})}
              className={`min-h-11 px-3 py-2 text-[14px] font-black uppercase italic transition sm:px-5 ${id === "shop" ? "shop-tab text-white" : `-skew-x-12 ${tab === id ? "bg-white text-black" : "text-slate-300 hover:bg-white/10"}`}`}>{name}</button>
          ))}
        </nav>
        {ready && s && (
          <div className={`menu-fade ml-auto flex items-center gap-4 pb-2 text-[13px] font-bold italic ${intro ? "opacity-0" : ""}`}>
            <span>LVL {s.level}</span>
            <span>{game!.rating.toFixed(1)}</span>
            <span className="text-emerald-300">{money(s.money)}</span>
          </div>
        )}
      </header>

      <div className={`menu-fade flex flex-1 flex-col px-3 py-3 sm:px-10 sm:py-5 ${intro ? "translate-y-3 opacity-0" : ""}`}>
        <main className="mx-auto w-full max-w-6xl flex-1">
          {!ready && (
            <div className="flex items-center gap-3 text-sm font-bold uppercase italic">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-accent-500" /> Строим город
            </div>
          )}
          {ready && tab === "play" && (
            <div className="menu-play grid h-full gap-3 sm:grid-cols-3 sm:grid-rows-[minmax(230px,1fr)_auto]">
              <Tile onClick={() => game!.start(false)} className="menu-start min-h-[180px] !bg-[linear-gradient(135deg,#3a3a3a,#161616_70%)] sm:col-span-2">
                <Skyline />
                <div className="relative text-4xl font-black uppercase italic sm:text-5xl">{started ? "Продолжить" : "Начать"}</div>
              </Tile>
              <div className="grid gap-3">
                <div className="flex min-h-[110px] flex-col justify-end bg-[#181818]/90 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-[.2em]">Сегодня вдвойне</div>
                  <b className="text-xl uppercase italic leading-tight">{daily.title}</b>
                  <span className="text-[13px] font-bold text-accent-300">Челлендж дня ×2</span>
                </div>
                <div className="relative flex min-h-[110px] flex-col justify-end overflow-hidden bg-[#181818]/90 p-4">
                  <CarShot id={car.id} className="pointer-events-none absolute inset-x-0 top-0 h-4/5 w-full object-contain" />
                  <b className="relative text-xl uppercase italic leading-tight">{car.name}</b>
                </div>
              </div>
              {([["Поездки", String(s!.rides)], ["Спецзадания", `${s!.missionsDone.length} / 14`], ["Медали", String(Object.values(s!.medals).reduce((a, b) => a + b, 0))]] as const).map(([name, value]) => (
                <div key={name} className="border-l-4 border-accent-500 bg-[#181818]/90 px-4 py-3">
                  <div className="text-3xl font-black italic tabular-nums">{value}</div>
                  <div className="text-[13px] uppercase text-slate-300">{name}</div>
                </div>
              ))}
            </div>
          )}
          {ready && tab === "settings" && (
            <div className="bg-[#131313]/92 p-4 sm:p-6">
              <Settings game={game!} />
              {started && (
                <button onClick={() => (confirm ? (setConfirm(false), game!.start(true)) : setConfirm(true))}
                  className={`mt-4 px-4 py-2 text-[13px] font-black uppercase italic ${confirm ? "bg-white text-black" : "ring-1 ring-white/20"}`}>
                  {confirm ? "Точно стереть прогресс и начать заново?" : "Новая игра"}
                </button>
              )}
            </div>
          )}
          {ready && tab === "about" && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ABOUT.map(([icon, name, text]) => (
                <article key={name} className="border-t-4 border-accent-500 bg-[#181818]/92 p-4">
                  <div className="h-1 w-8 bg-white" title={icon} />
                  <h2 className="mt-1 text-lg font-black uppercase italic">{name}</h2>
                  <p className="text-[13px] leading-snug text-slate-200">{text}</p>
                </article>
              ))}
            </div>
          )}
          {ready && tab === "shop" && <MenuShop game={game!} />}
        </main>

      </div>
    </Scroll>
    </div>
    </>
  );
}
