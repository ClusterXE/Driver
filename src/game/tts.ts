// Озвучка реплик системным голосом браузера (Web Speech API). Без загрузок из сети.

export type VoiceMode = "system" | "off";
export type Role = "driver" | "man" | "woman" | "anchor" | "villain" | "robot";

const ROLES: Record<Role, { rate: number; pitch: number; female: boolean }> = {
  driver: { rate: 1.05, pitch: 0.85, female: false },
  man: { rate: 1.03, pitch: 0.95, female: false },
  woman: { rate: 1.06, pitch: 1.15, female: true },
  anchor: { rate: 1.08, pitch: 1.05, female: true },
  villain: { rate: 0.88, pitch: 0.45, female: false },
  robot: { rate: 0.98, pitch: 1.6, female: false },
};

const FEMALE = /irina|milena|svetlana|alena|katya|tatyana|katerina|anna|elena|dariya|female|жен|google/i;
const MALE = /pavel|павел|dmitr|дмитр|yuri|юри|maxim|максим|artem|артем|nikolai|николай|aleksandr|alexander|microsoft pavel|\bmale\b|муж/i;
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
/** возраст и темперамент персонажа по имени */
const manner = (who: string) =>
  /Бабушка|Петровна|Борисович|Профессор|Вениаминов|Сплинтер|Ветеринар/.test(who) ? { rate: -0.14, pitch: -0.08 }
  : /Микеланджело|Паук|Эмильен|Костя|Никита/.test(who) ? { rate: 0.12, pitch: 0.18 }
  : /Комиссар|Капитан|Гордон|Нол|Дон|Бэтмен/.test(who) ? { rate: -0.08, pitch: -0.2 }
  : { rate: 0, pitch: 0 };

/** голос и интонация реплики. Водитель всегда звучит по-мужски. */
export function voiceFor(voices: SpeechSynthesisVoice[], role: Role, who: string, text: string) {
  const ru = voices.filter((v) => v.lang.toLowerCase().startsWith("ru"));
  const males = ru.filter((v) => MALE.test(v.name));
  const females = ru.filter((v) => FEMALE.test(v.name) && !MALE.test(v.name));
  const base = ROLES[role];
  const h = hash(who);
  let { rate, pitch } = base;
  let voice: SpeechSynthesisVoice | undefined;
  if (role === "driver") {
    // нет мужского голоса в системе — сильно понижаем локальный (сетевые голоса тон не меняют)
    voice = males[0] ?? ru.find((v) => v.localService) ?? ru[0];
    if (!males.length) pitch = 0.5;
  } else {
    const pool = base.female ? females : males.length > 1 ? males.slice(1) : males;
    voice = pool.length ? pool[h % pool.length] : ru[h % (ru.length || 1)];
    const m = manner(who);
    rate += m.rate + ((h % 7) - 3) * 0.025;
    pitch += m.pitch + ((h % 11) - 5) * 0.028;
    // чужим по полу голосом: сдвигаем тон
    if (!base.female && voice && !MALE.test(voice.name)) pitch -= 0.3;
    if (base.female && voice && MALE.test(voice.name)) pitch += 0.45;
    // мужские персонажи не должны звучать как водитель
    if (!base.female && role === "man" && males.length <= 1) pitch += h % 2 ? 0.14 : -0.14;
  }
  const loud = (text.match(/!/g)?.length ?? 0) > 0;
  if (loud) rate += 0.09;
  if (/…|\.\.\./.test(text)) rate -= 0.1;
  if (role !== "driver") pitch += loud ? 0.06 : text.trim().endsWith("?") ? 0.05 : 0;
  return { voice, rate: Math.max(0.7, Math.min(1.4, rate)), pitch: Math.max(0.3, Math.min(1.9, pitch)) };
}

const MODE_KEY = "driver-voice";
const clean = (s: string) =>
  s.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/(:\)|:D|;\)|:\(|:\/)/g, "").replace(/\s{2,}/g, " ").trim();
/** сколько примерно звучит фраза — чтобы персонаж «говорил» и без звука */
const estimate = (text: string) => Math.min(9000, 500 + text.length * 62);

export class Voice {
  mode: VoiceMode = "system";
  private queue: { text: string; role: Role; who: string; at: number }[] = [];
  private busy = false;
  private token = 0;
  private mouthUntil = 0;
  private speaking = false;
  private duck: (on: boolean) => void;
  private muted: () => boolean;

  constructor(_getCtx: () => AudioContext | null, duck: (on: boolean) => void, muted: () => boolean) {
    this.duck = duck;
    this.muted = muted;
    try {
      if (localStorage.getItem(MODE_KEY) === "off") this.mode = "off";
    } catch {
      /* хранилище недоступно */
    }
  }

  setMode(m: VoiceMode) {
    this.mode = m;
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* хранилище недоступно */
    }
    this.stop();
  }

  get label() {
    if (this.mode === "off") return "выкл";
    return "speechSynthesis" in window ? "системный голос" : "не поддерживается";
  }

  /** идёт ли сейчас реплика персонажа (для липсинка) */
  get talking() {
    return this.speaking || performance.now() < this.mouthUntil;
  }

  /** пошевелить губами, даже если звук выключен */
  mime(raw: string) {
    this.mouthUntil = Math.max(this.mouthUntil, performance.now() + estimate(clean(raw)));
  }

  load() {
    // системным голосам загрузка не нужна, но список подгружается лениво
    if ("speechSynthesis" in window) speechSynthesis.getVoices();
  }

  say(raw: string, role: Role, who = "") {
    const text = clean(raw);
    if (text.length < 2) return;
    if (this.mode === "off" || this.muted() || !("speechSynthesis" in window)) return;
    this.queue.push({ text, role, who, at: performance.now() });
    // не копим очередь: старые реплики уже неактуальны
    if (this.queue.length > 4) this.queue.splice(0, this.queue.length - 4);
    this.next();
  }

  private next() {
    if (this.busy) return;
    let line = this.queue.shift();
    while (line && performance.now() - line.at > 20000) line = this.queue.shift();
    if (!line) return;
    this.busy = true;
    const token = ++this.token;
    const u = new SpeechSynthesisUtterance(line.text);
    u.lang = "ru-RU";
    const v = voiceFor(speechSynthesis.getVoices(), line.role, line.who, line.text);
    if (v.voice) u.voice = v.voice;
    u.rate = v.rate;
    u.pitch = v.pitch;
    let done = false;
    const end = () => {
      if (done || token !== this.token) return;
      done = true;
      clearTimeout(guard);
      this.speaking = false;
      this.busy = false;
      this.duck(false);
      this.next();
    };
    // некоторые браузеры не присылают onend
    const guard = window.setTimeout(end, estimate(line.text) * 1.8 + 1500);
    u.onstart = () => {
      if (token === this.token) this.speaking = true;
    };
    u.onend = end;
    u.onerror = end;
    this.duck(true);
    speechSynthesis.speak(u);
  }

  stop() {
    this.queue = [];
    this.token++;
    this.busy = false;
    this.speaking = false;
    this.mouthUntil = 0;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    this.duck(false);
  }

  dispose() {
    this.stop();
  }
}
