// Озвучка реплик моделью Kokoro-82M (ONNX, q8) в отдельном потоке.
// Русского голоса у Kokoro нет, поэтому текст переводится в IPA через eSpeak NG (ru),
// а фонемы подаются в модель напрямую. Библиотеки и модель (~90 МБ) загружаются
// из сети один раз и кэшируются браузером — в сборку игры они не входят.
// Пока модель не готова (или нет интернета), говорит системный русский голос.

export type VoiceMode = "kokoro" | "system" | "off";
export type Role = "driver" | "man" | "woman" | "anchor" | "villain" | "robot";

const ROLES: Record<Role, { voice: string; speed: number; pitch: number }> = {
  driver: { voice: "em_alex", speed: 1.05, pitch: 0.9 },
  man: { voice: "hm_omega", speed: 1, pitch: 0.75 },
  woman: { voice: "ef_dora", speed: 1.02, pitch: 1.2 },
  anchor: { voice: "ff_siwis", speed: 1.05, pitch: 1.05 },
  villain: { voice: "em_santa", speed: 0.85, pitch: 0.5 },
  robot: { voice: "hm_psi", speed: 0.95, pitch: 1.5 },
};

const WORKER = `
const HF = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX";
let tts = null, espeak = null, wasm = null;
const styles = {};
async function load() {
  const [kokoro, es] = await Promise.all([
    import("https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js"),
    import("https://cdn.jsdelivr.net/npm/espeak-ng@1.0.2/dist/espeak-ng.js"),
  ]);
  espeak = es.default;
  wasm = await WebAssembly.compile(await (await fetch("https://cdn.jsdelivr.net/npm/espeak-ng@1.0.2/dist/espeak-ng.wasm")).arrayBuffer());
  tts = await kokoro.KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
    dtype: "q8", device: "wasm",
    progress_callback: (p) => { if (p.status === "progress" && /onnx$/.test(p.file)) postMessage({ type: "progress", value: p.progress }); },
  });
}
async function phonemes(text) {
  const m = await espeak({
    arguments: ["--phonout", "out", "-q", "--ipa=3", "-v", "ru", text],
    instantiateWasm: (imports, done) => { WebAssembly.instantiate(wasm, imports).then((i) => done(i, wasm)); return {}; },
  });
  return m.FS.readFile("out", { encoding: "utf8" });
}
async function ipa(text) {
  let out = "";
  for (const part of text.match(/[^.,!?;:…—]+[.,!?;:…—]*/g) || []) {
    const punct = (part.match(/[.,!?;:…—]+$/) || [""])[0];
    const words = part.slice(0, part.length - punct.length).trim();
    if (words) out += (await phonemes(words)).replace(/\\s+/g, " ").trim();
    out += punct + " ";
  }
  return out.replace(/[\\u200d\\u0361_"]/g, "").replace(/tʃ/g, "ʧ").replace(/tɕ/g, "ʨ").replace(/ts/g, "ʦ").replace(/dʒ/g, "ʤ")
    .replace(/[ɭɫ]/g, "l").replace(/ɵ/g, "o").replace(/ʉ/g, "u").replace(/[ʑʐ]/g, "ʒ").trim();
}
async function synth({ text, voice, speed }) {
  const { input_ids } = tts.tokenizer(await ipa(text), { truncation: true });
  styles[voice] ||= new Float32Array(await (await fetch(HF + "/resolve/main/voices/" + voice + ".bin")).arrayBuffer());
  const n = Math.min(Math.max(input_ids.dims.at(-1) - 2, 0), 509);
  const Tensor = input_ids.constructor;
  const { waveform } = await tts.model({
    input_ids,
    style: new Tensor("float32", styles[voice].slice(n * 256, n * 256 + 256), [1, 256]),
    speed: new Tensor("float32", [speed], [1]),
  });
  return new Float32Array(waveform.data);
}
let chain = Promise.resolve();
onmessage = (e) => {
  const d = e.data;
  chain = chain.then(async () => {
    try {
      if (d.type === "load") { await load(); postMessage({ type: "ready" }); }
      else { const samples = await synth(d); postMessage({ type: "audio", id: d.id, samples }, [samples.buffer]); }
    } catch (err) {
      postMessage({ type: d.type === "load" ? "error" : "fail", id: d.id, message: String(err) });
    }
  });
};
`;

const MODE_KEY = "driver-voice";
const clean = (t: string) =>
  t
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .replace(/[:;]-?[)(D/]+/g, "")
    .replace(/\)+$/g, "")
    .replace(/₽/g, " рублей")
    .replace(/[«»"]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

interface Line {
  id: number;
  text: string;
  role: Role;
  at: number;
}

export class Voice {
  mode: VoiceMode = "kokoro";
  status: "idle" | "loading" | "ready" | "error" = "idle";
  progress = 0;
  private worker: Worker | null = null;
  private cache = new Map<string, Float32Array>();
  private pending = new Map<string, Promise<Float32Array | null>>();
  private waiting = new Map<number, (s: Float32Array | null) => void>();
  private queue: Line[] = [];
  private busy = false;
  private nextId = 1;
  private source: AudioBufferSourceNode | null = null;
  private getCtx: () => AudioContext | null;
  private duck: (on: boolean) => void;
  private muted: () => boolean;

  constructor(getCtx: () => AudioContext | null, duck: (on: boolean) => void, muted: () => boolean) {
    this.getCtx = getCtx;
    this.duck = duck;
    this.muted = muted;
    try {
      const m = localStorage.getItem(MODE_KEY);
      if (m === "system" || m === "off") this.mode = m;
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
    if (this.mode === "system") return "системный голос";
    if (this.status === "ready") return "Kokoro";
    if (this.status === "loading") return `Kokoro: загрузка ${Math.round(this.progress)}%`;
    if (this.status === "error") return "Kokoro недоступен · системный голос";
    return "Kokoro";
  }

  load() {
    if (this.mode !== "kokoro" || this.worker) return;
    try {
      const url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
      this.worker = new Worker(url, { type: "module" });
    } catch {
      this.status = "error";
      return;
    }
    this.status = "loading";
    this.worker.onerror = () => (this.status = "error");
    this.worker.onmessage = (e) => {
      const d = e.data;
      if (d.type === "progress") this.progress = d.value;
      else if (d.type === "ready") this.status = "ready";
      else if (d.type === "error") {
        console.warn("Kokoro:", d.message);
        this.status = "error";
      } else {
        this.waiting.get(d.id)?.(d.type === "audio" ? d.samples : null);
        this.waiting.delete(d.id);
      }
    };
    this.worker.postMessage({ type: "load" });
  }

  private synth(text: string, role: Role): Promise<Float32Array | null> {
    const key = role + "|" + text;
    const hit = this.cache.get(key);
    if (hit) return Promise.resolve(hit);
    const running = this.pending.get(key);
    if (running) return running;
    const id = this.nextId++;
    const job = new Promise<Float32Array | null>((resolve) => {
      this.waiting.set(id, (s) => {
        if (s) {
          this.cache.set(key, s);
          if (this.cache.size > 60) this.cache.delete(this.cache.keys().next().value!);
        }
        resolve(s);
      });
      this.worker!.postMessage({ type: "synth", id, text, voice: ROLES[role].voice, speed: ROLES[role].speed });
    });
    this.pending.set(key, job);
    void job.then(() => this.pending.delete(key));
    return job;
  }

  /** заранее синтезировать реплику, которая скоро прозвучит */
  prefetch(raw: string, role: Role) {
    const text = clean(raw);
    if (this.mode === "kokoro" && this.status === "ready" && !this.muted() && text.length > 1) void this.synth(text, role);
  }

  say(raw: string, role: Role) {
    const text = clean(raw);
    if (this.mode === "off" || this.muted() || text.length < 2) return;
    this.queue.push({ id: this.nextId++, text, role, at: performance.now() });
    // не копим очередь: старые реплики уже неактуальны
    if (this.queue.length > 3) this.queue.splice(0, this.queue.length - 3);
    void this.pump();
  }

  stop() {
    this.queue = [];
    try {
      this.source?.stop();
    } catch {
      /* уже остановлен */
    }
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    this.duck(false);
  }

  private async pump() {
    if (this.busy) return;
    this.busy = true;
    while (this.queue.length) {
      const line = this.queue.shift()!;
      if (performance.now() - line.at > 14000) continue;
      this.duck(true);
      const ctx = this.getCtx();
      if (this.mode === "kokoro" && this.status === "ready" && ctx) {
        const samples = await this.synth(line.text, line.role);
        if (samples && !this.muted() && performance.now() - line.at < 20000) await this.playBuffer(ctx, samples);
      } else await this.system(line);
    }
    this.duck(false);
    this.busy = false;
  }

  private playBuffer(ctx: AudioContext, samples: Float32Array) {
    return new Promise<void>((done) => {
      const buf = ctx.createBuffer(1, samples.length, 24000);
      buf.getChannelData(0).set(samples);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.onended = () => done();
      this.source = src;
      src.start();
    });
  }

  private system(line: Line) {
    return new Promise<void>((done) => {
      if (typeof speechSynthesis === "undefined") return done();
      const ru = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("ru"));
      const u = new SpeechSynthesisUtterance(line.text);
      u.lang = "ru-RU";
      if (ru.length) u.voice = ru[line.role === "woman" || line.role === "anchor" ? 0 : ru.length - 1];
      u.pitch = ROLES[line.role].pitch;
      u.rate = 1.1;
      const t = window.setTimeout(done, 2500 + line.text.length * 110);
      u.onend = u.onerror = () => {
        clearTimeout(t);
        done();
      };
      speechSynthesis.speak(u);
    });
  }

  dispose() {
    this.stop();
    this.worker?.terminate();
    this.worker = null;
  }
}
