// Озвучка реплик системным голосом браузера (Web Speech API). Без загрузок из сети.

export type VoiceMode = "system" | "off";
export type Role = "driver" | "man" | "woman" | "anchor" | "villain" | "robot";

const ROLES: Record<Role, { rate: number; pitch: number; female: boolean }> = {
  driver: { rate: 1.08, pitch: 0.9, female: false },
  man: { rate: 1.03, pitch: 0.75, female: false },
  woman: { rate: 1.06, pitch: 1.25, female: true },
  anchor: { rate: 1.08, pitch: 1.05, female: true },
  villain: { rate: 0.88, pitch: 0.45, female: false },
  robot: { rate: 0.98, pitch: 1.6, female: false },
};

const MODE_KEY = "driver-voice";
const clean = (s: string) =>
  s.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/(:\)|:D|;\)|:\(|:\/)/g, "").replace(/\s{2,}/g, " ").trim();
/** сколько примерно звучит фраза — чтобы персонаж «говорил» и без звука */
const estimate = (text: string) => Math.min(9000, 500 + text.length * 62);

export class Voice {
  mode: VoiceMode = "system";
  private queue: { text: string; role: Role; at: number }[] = [];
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

  say(raw: string, role: Role) {
    const text = clean(raw);
    if (text.length < 2) return;
    if (this.mode === "off" || this.muted() || !("speechSynthesis" in window)) return;
    this.queue.push({ text, role, at: performance.now() });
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
    const role = ROLES[line.role];
    const ru = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("ru"));
    const female = /irina|milena|svetlana|alena|katya|tatyana|female|жен/i;
    const match = ru.find((v) => female.test(v.name) === role.female) ?? ru[0];
    if (match) u.voice = match;
    u.rate = role.rate;
    u.pitch = role.pitch;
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
