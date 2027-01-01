// Настройки: управление, звук, озвучка, графика, камера и клавиши.
import type { ReactNode } from "react";
import type { Game } from "../game/engine";
import { useLayout } from "../hooks/useDevice";

const KEYS = [
  ["WASD / стрелки", "езда"],
  ["Пробел", "ручник и дрифт"],
  ["F + поворот", "дрифт на ходу"],
  ["P", "свернуть телефон"],
  ["H", "сигнал"],
  ["Shift", "нитро"],
  ["1 2 3 4", "ответы"],
  ["J", "события"],
  ["E", "начать челлендж"],
  ["V", "спецприём"],
  ["G", "путь на крыши"],
  ["B", "бизнес"],
  ["Q · Tab", "телефон"],
  ["Enter", "принять заказ"],
  ["T", "режим управления"],
  ["C", "масштаб"],
  ["M · N", "радио и станция"],
  ["Esc", "пауза"],
];

const TOUCH_KEYS = [
  ["◀ ▶", "руль (палец можно перекатывать)"],
  ["Газ · Тормоз", "езда, тормоз — задний ход"],
  ["Дрифт", "поверните руль на ходу и жмите"],
  ["Ручник · Нитро", "удерживать"],
  ["Сигнал · Камера", "гудок и масштаб"],
  ["Телефон", "заказы, события, улица"],
  ["Плашка уровня", "бизнес, гараж, сервис"],
];

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 py-2.5">
      <span className="text-[13px] font-bold uppercase italic">{name}</span>
      <div className="flex min-w-[200px] flex-1 justify-end gap-1 sm:flex-none">{children}</div>
    </div>
  );
}

function Seg<T extends string | number | boolean>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <>
      {options.map(([id, name]) => (
        <button key={String(id)} onClick={(e) => { onPick(id); e.currentTarget.blur(); }}
          className={`flex-1 rounded px-3 py-1.5 text-[13px] font-bold transition ${value === id ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"}`}>{name}</button>
      ))}
    </>
  );
}

export default function Settings({ game }: { game: Game }) {
  const keys = useLayout() === "pc" ? KEYS : TOUCH_KEYS;
  const s = game.settings;
  return (
    <div className="grid gap-x-10 lg:grid-cols-2">
      <div>
        <Row name="Управление"><Seg value={game.control} options={[["full", "Руль"], ["turns", "Повороты"]]} onPick={(v) => game.setControl(v)} /></Row>
        <Row name="Камера"><Seg value={s.zoom} options={[[0, "Близко"], [1, "Средне"], [2, "Далеко"]]} onPick={(v) => game.applySettings({ zoom: v })} /></Row>
        <Row name="Графика"><Seg value={s.quality} options={[["high", "Высокая"], ["low", "Быстрая"]]} onPick={(v) => game.applySettings({ quality: v })} /></Row>
        <Row name="Звук"><Seg value={s.muted} options={[[false, "Вкл"], [true, "Выкл"]]} onPick={(v) => game.applySettings({ muted: v })} /></Row>
        <Row name="Музыка">
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => game.applySettings({ volume: Number(e.target.value) })} className="w-full accent-[#4a4a4a]" />
        </Row>
        <Row name="Озвучка"><Seg value={game.voice.mode} options={[["system", "Системная"], ["off", "Выкл"]]} onPick={(v) => { game.voice.setMode(v); game.voice.load(); game.emit(); }} /></Row>
        <Row name="Ответы"><Seg value={game.chat.auto} options={[[false, "Сам"], [true, "Авто"]]} onPick={(v) => { game.chat.setAuto(v); game.emit(); }} /></Row>
      </div>
      <dl className="mt-3 grid grid-cols-2 content-start gap-x-4 gap-y-1.5 text-[13px] lg:mt-0">
        {keys.map(([k, v]) => (
          <div key={k} className="flex items-center gap-2">
            <dt className="rounded bg-white/10 px-1.5 py-0.5 text-[12px] font-bold">{k}</dt>
            <dd className="text-slate-300">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
