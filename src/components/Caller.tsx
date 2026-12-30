// Персонаж спецзадания над чатом: говорит (липсинк), моргает и держит карточку миссии.
import { useEffect, useState } from "react";
import type { Game } from "../game/engine";
import { STORIES_X, type Face } from "../game/storyData";

const MOUTHS = [
  <path key="0" d="M50 82 Q60 86 70 82" stroke="#5b1d1d" strokeWidth="2.6" fill="none" strokeLinecap="round" />,
  <ellipse key="1" cx="60" cy="83" rx="7" ry="3.5" fill="#5b1d1d" />,
  <g key="2"><ellipse cx="60" cy="84" rx="9" ry="7" fill="#5b1d1d" /><ellipse cx="60" cy="88" rx="5" ry="2.5" fill="#e26a6a" /><rect x="54" y="78" width="12" height="3" rx="1" fill="#fff" /></g>,
  <ellipse key="3" cx="60" cy="83" rx="4.5" ry="5.5" fill="#5b1d1d" />,
];

function Portrait({ face, game }: { face: Face; game: Game }) {
  const [mouth, setMouth] = useState(0);
  const [blink, setBlink] = useState(false);
  const [bob, setBob] = useState(0);
  useEffect(() => {
    let n = 0;
    const timer = setInterval(() => {
      n++;
      const talking = game.voice.talking && game.mode === "play";
      // рот меняет форму, пока звучит реплика
      setMouth((m) => (talking ? (m + 1 + Math.floor(Math.random() * 3)) % 4 : 0));
      setBob(talking ? (n % 4 < 2 ? 1 : 0) : 0);
      setBlink(n % 34 === 0);
    }, 95);
    return () => clearInterval(timer);
  }, [game]);

  const mask = face.hat === "spider";
  return (
    <svg viewBox="0 0 120 130" className="h-full w-full">
      <rect width="120" height="130" fill={face.bg} />
      <circle cx="60" cy="52" r="52" fill="#fff" opacity=".06" />
      {face.style === "long" && <path d="M22 62 Q18 14 60 14 Q102 14 98 62 L102 108 L18 108 Z" fill={face.hair} />}
      <path d="M12 130 Q16 96 46 93 L74 93 Q104 96 108 130 Z" fill={face.coat} />
      <path d="M46 93 L60 112 L74 93 Z" fill="#f1f5f9" opacity=".85" />
      <g transform={`translate(0 ${bob})`}>
        <rect x="50" y="78" width="20" height="18" fill={face.skin} />
        {face.hat !== "turtle" && !mask && <><circle cx="30" cy="62" r="6" fill={face.skin} /><circle cx="90" cy="62" r="6" fill={face.skin} /></>}
        <ellipse cx="60" cy="60" rx="30" ry="34" fill={face.skin} />
        {face.style === "wild" && [28, 38, 50, 62, 74, 86, 94].map((x, i) => <circle key={x} cx={x} cy={34 - (i % 2) * 8 + Math.abs(x - 60) * 0.2} r="12" fill={face.hair} />)}
        {face.style === "short" && <path d="M30 52 Q30 24 60 24 Q92 24 90 52 Q80 36 62 37 Q42 36 30 52 Z" fill={face.hair} />}
        {face.style === "spiky" && <path d="M29 50 L30 24 L43 34 L48 16 L60 31 L72 15 L77 33 L92 23 L91 50 Q75 36 60 37 Q42 36 29 50 Z" fill={face.hair} />}
        {face.style === "bun" && <><circle cx="60" cy="20" r="12" fill={face.hair} /><path d="M30 56 Q28 24 60 24 Q92 24 90 56 Q82 34 60 34 Q38 34 30 56 Z" fill={face.hair} /></>}
        {face.style === "long" && <path d="M30 54 Q32 24 60 24 Q90 24 90 54 Q78 34 52 36 Q38 38 30 54 Z" fill={face.hair} />}
        {face.hat === "bat" && <path d="M28 70 L27 8 L44 30 Q60 24 76 30 L93 8 L92 70 L74 70 Q60 58 46 70 Z" fill="#14161d" />}
        {face.hat === "turtle" && <><rect x="30" y="47" width="60" height="16" fill="#2563eb" /><path d="M90 52 L108 46 L100 58 L108 68 L90 61 Z" fill="#2563eb" /></>}
        {mask && [0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1="60" y1="60" x2={60 + Math.cos((i * Math.PI) / 3) * 34} y2={60 + Math.sin((i * Math.PI) / 3) * 36} stroke="#111" strokeWidth=".8" />)}
        {mask ? (
          <><path d="M36 50 Q52 52 55 66 Q40 68 36 50 Z" fill="#fff" stroke="#111" strokeWidth="2.5" /><path d="M84 50 Q68 52 65 66 Q80 68 84 50 Z" fill="#fff" stroke="#111" strokeWidth="2.5" /></>
        ) : (
          [47, 73].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="57" rx="6" ry={blink ? 0.6 : 5} fill="#fff" />
              {!blink && <circle cx={x} cy="58" r="2.6" fill="#1f2937" />}
              <path d={`M${x - 7} 48 Q${x} 45 ${x + 7} 48`} stroke="#3f2a1d" strokeWidth="2.4" fill="none" opacity={face.hat === "bat" ? 0 : 1} />
            </g>
          ))
        )}
        {face.glasses === "dark" && <path d="M36 50 H56 L54 64 H40 Z M64 50 H84 L80 64 H66 Z M56 53 H64" fill="#0b0d12" stroke="#0b0d12" strokeWidth="2.5" />}
        {face.glasses === "clear" && <g stroke="#1f2937" strokeWidth="2" fill="#bae6fd" fillOpacity=".25"><circle cx="47" cy="57" r="10" /><circle cx="73" cy="57" r="10" /><path d="M57 57 H63" /></g>}
        {!mask && <path d="M60 60 L56 72 L62 72" stroke="#00000055" strokeWidth="2" fill="none" />}
        {face.beard === "full" && <path d="M32 68 Q36 104 60 103 Q84 104 88 68 Q76 80 60 76 Q44 80 32 68 Z" fill={face.hair} />}
        {face.beard === "goatee" && <path d="M51 90 Q60 104 69 90 Z" fill={face.hair} />}
        {!mask && MOUTHS[mouth]}
        {face.beard === "mustache" && <path d="M44 79 Q52 72 60 77 Q68 72 76 79 Q68 80 60 79 Q52 80 44 79 Z" fill={face.hair} />}
        {mask && mouth > 0 && <ellipse cx="60" cy="84" rx="8" ry={mouth * 1.6} fill="#8f1d25" />}
        {face.hat === "fedora" && <><ellipse cx="60" cy="36" rx="44" ry="7" fill="#1c1917" /><path d="M36 36 Q38 8 60 12 Q82 8 84 36 Z" fill="#292524" /><rect x="37" y="28" width="46" height="6" fill="#7f1d1d" /></>}
        {face.hat === "cap" && <><path d="M31 40 Q34 14 60 16 Q88 14 89 40 Z" fill="#8a6d3b" /><rect x="56" y="36" width="40" height="7" rx="3" fill="#6f5630" /></>}
        {face.hat === "police" && <><path d="M30 34 Q34 14 60 14 Q86 14 90 34 Z" fill="#1e3a8a" /><rect x="30" y="32" width="60" height="7" fill="#0f172a" /><circle cx="60" cy="25" r="4" fill="#facc15" /></>}
      </g>
    </svg>
  );
}

export default function Caller({ game }: { game: Game }) {
  const c = game.caller;
  if (!c) return null;
  const story = STORIES_X[c.id];
  const q = game.quest;
  return (
    <div className="flex items-end justify-end gap-2">
      {q && (
        <div className="min-w-0 flex-1 space-y-1 rounded-xl bg-[#10131a]/92 p-2 text-[10px] ring-1 ring-white/10">
          <div className="truncate text-[11px] font-bold">{c.icon} {c.title}</div>
          {story.item && <div className="text-slate-300">{story.item.icon} {story.item.name}: <b className="text-amber-300">{q.found}/{q.total}</b></div>}
          {story.meter && (
            <div className="flex items-center gap-1.5">
              <span className="whitespace-nowrap">{story.meter.icon} {story.meter.name}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div className={`h-full ${q.meter >= 45 ? "bg-emerald-400" : "bg-rose-400"}`} style={{ width: `${q.meter}%` }} />
              </div>
            </div>
          )}
          {q.bonus > 0 && <div className="text-emerald-300">бонус +{q.bonus} ₽</div>}
          <button onClick={(e) => { q.use(); game.emit(); e.currentTarget.blur(); }} disabled={q.cooldown > 0}
            className={`w-full rounded-lg px-2 py-1 text-[11px] font-semibold ${q.cooldown > 0 ? "bg-white/[.05] text-slate-500" : "bg-amber-400 text-[#14161b]"}`}>
            {story.ability.icon} {story.ability.name} {q.cooldown > 0 ? `· ${Math.ceil(q.cooldown)} с` : "· V"}
          </button>
        </div>
      )}
      <div className="w-[104px] shrink-0 overflow-hidden rounded-2xl bg-[#10131a] shadow-2xl ring-2 ring-amber-400/80 [@media(max-height:640px)]:w-[76px]">
        <div className="h-[112px] [@media(max-height:640px)]:h-[82px]"><Portrait face={story.face} game={game} /></div>
        <div className="truncate px-1 py-0.5 text-center text-[9px] font-bold">{c.name}</div>
      </div>
    </div>
  );
}
