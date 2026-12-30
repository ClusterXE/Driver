// Радио и звуки.
// «Cozy FM» играет треки из src/assets/radio/ (пак Cozy Tunes), остальные станции
// синтезируются WebAudio. Свои файлы можно загрузить прямо в приложении радио.

const bundled = import.meta.glob("../assets/radio/*.{mp3,ogg,m4a,wav}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

interface Station {
  id: string;
  name: string;
  freq: string;
  bpm: number;
  chords: number[][];
  style: "lofi" | "synth" | "retro" | "jazz";
}

const SYNTH_STATIONS: Station[] = [
  { id: "lofi", name: "Lo-Fi Двор", freq: "88.3", bpm: 76, style: "lofi", chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]] },
  { id: "synth", name: "Неон FM", freq: "96.0", bpm: 108, style: "synth", chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]] },
  { id: "retro", name: "Ретро Бит", freq: "101.7", bpm: 122, style: "retro", chords: [[60, 64, 67], [57, 60, 64], [62, 65, 69], [55, 59, 62]] },
  { id: "jazz", name: "Ночной Джаз", freq: "104.5", bpm: 92, style: "jazz", chords: [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [57, 61, 64, 67]] },
];

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class GameAudio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private engineOsc!: OscillatorNode;
  private engineGain!: GainNode;
  private rainGain!: GainNode;
  private noise!: AudioBuffer;
  private timer = 0;
  private step = 0;
  private nextTime = 0;
  private player = typeof Audio !== "undefined" ? new Audio() : null;
  private cozy = Object.entries(bundled)
    .map(([path, url]) => ({ name: path.split("/").pop()!.replace(/\.\w+$/, ""), url }))
    .sort(() => Math.random() - 0.5);
  private mine: { name: string; url: string }[] = [];
  private track = 0;

  station = 0;
  playing = false;
  volume = 0.6;
  muted = false;
  /** увеличивается при каждом действии пассажира/водителя с радио */
  changes = 0;

  private get list() {
    const list: { name: string; freq: string; files?: { name: string; url: string }[]; synth?: Station }[] = [];
    if (this.cozy.length) list.push({ name: "Cozy FM", freq: "92.4", files: this.cozy });
    for (const s of SYNTH_STATIONS) list.push({ name: s.name, freq: s.freq, synth: s });
    if (this.mine.length) list.push({ name: "Моё радио", freq: "MP3", files: this.mine });
    return list;
  }

  get stations() {
    return this.list;
  }

  get hasTracks() {
    return !!this.list[this.station]?.files;
  }

  get nowPlaying() {
    return this.list[this.station]?.files?.[this.track]?.name ?? "прямой эфир";
  }

  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.gain.value = this.volume * 0.5;
    this.music.connect(this.master);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 45;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 260;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(lp).connect(this.engineGain).connect(this.sfx);
    this.engineOsc.start();

    const rain = ctx.createBufferSource();
    rain.buffer = this.noise;
    rain.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.value = 2500;
    hp.Q.value = 0.4;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(hp).connect(this.rainGain).connect(this.sfx);
    rain.start();

    if (this.player) this.player.onended = () => this.nextTrack();
    this.timer = window.setInterval(() => this.schedule(), 60);
  }

  dispose() {
    clearInterval(this.timer);
    this.player?.pause();
    void this.ctx?.close();
    this.ctx = null;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.value = m ? 0 : 1;
    if (this.player) this.player.muted = m;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.music.gain.value = v * 0.5;
    if (this.player) this.player.volume = v;
  }

  toggle() {
    this.playing = !this.playing;
    this.changes++;
    this.apply();
  }

  tune(i: number) {
    const next = (i + this.stations.length) % this.stations.length;
    if (next !== this.station) {
      this.track = 0;
      this.player?.removeAttribute("src");
    }
    this.station = next;
    this.playing = true;
    this.step = 0;
    this.changes++;
    this.apply();
  }

  addFiles(list: FileList) {
    const start = this.mine.length;
    for (const f of Array.from(list)) this.mine.push({ name: f.name.replace(/\.\w+$/, ""), url: URL.createObjectURL(f) });
    if (this.mine.length > start) {
      this.tune(this.stations.length - 1);
      this.track = start;
      this.player?.removeAttribute("src");
      this.apply();
    }
  }

  nextTrack() {
    const files = this.list[this.station]?.files;
    if (!files || !this.player) return;
    this.track = (this.track + 1) % files.length;
    this.player.removeAttribute("src");
    this.apply();
  }

  private apply() {
    if (!this.player) return;
    const files = this.list[this.station]?.files;
    if (this.playing && files) {
      if (!this.player.getAttribute("src")) this.player.src = files[this.track].url;
      this.player.volume = this.volume;
      this.player.muted = this.muted;
      void this.player.play().catch(() => {});
    } else this.player.pause();
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.05;
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number, dest: AudioNode, cutoff = 4000, attack = 0.01) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hit(t: number, dur: number, vol: number, freq: number, dest: AudioNode, type: BiquadFilterType = "highpass") {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur);
  }

  private kick(t: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + 0.22);
  }

  private schedule() {
    const ctx = this.ctx;
    const st = this.list[this.station]?.synth;
    if (!ctx || !this.playing || !st || ctx.state !== "running") return;
    const len = 60 / st.bpm / 4; // шестнадцатая
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.25) {
      const s = this.step % 16;
      const bar = Math.floor(this.step / 16);
      const ch = st.chords[bar % st.chords.length];
      const t = this.nextTime + (st.style === "lofi" || st.style === "jazz" ? (s % 4 === 2 ? len * 0.35 : 0) : 0);
      const m = this.music;
      if (st.style === "lofi") {
        if (s === 0) ch.forEach((n, k) => this.tone(hz(n), t + k * 0.02, len * 15, "triangle", 0.11, m, 1400, 0.08));
        if (s === 0 || s === 10) this.kick(t, 0.5);
        if (s === 4 || s === 12) this.hit(t, 0.14, 0.18, 1500, m, "bandpass");
        if (s % 2 === 0) this.hit(t, 0.03, 0.05, 7000, m);
        if (s === 0 || s === 7) this.tone(hz(ch[0] - 24), t, len * 5, "sine", 0.3, m);
        if (s % 4 === 2 && (bar * 7 + s) % 3 === 0) this.tone(hz(ch[(bar + s) % ch.length] + 12), t, len * 4, "sine", 0.1, m);
      } else if (st.style === "synth") {
        if (s % 4 === 0) this.kick(t, 0.55);
        if (s % 2 === 0) this.tone(hz(ch[0] - 24 + (s % 4 === 2 ? 12 : 0)), t, len * 1.8, "sawtooth", 0.14, m, 700);
        this.tone(hz(ch[s % ch.length] + 12), t, len * 1.4, "square", 0.035, m, 2600);
        if (s === 4 || s === 12) this.hit(t, 0.18, 0.2, 1200, m, "bandpass");
        if (s === 0) ch.forEach((n) => this.tone(hz(n), t, len * 16, "sawtooth", 0.025, m, 1200, 0.3));
      } else if (st.style === "retro") {
        if (s % 4 === 0) this.kick(t, 0.5);
        if (s % 4 === 2) this.hit(t, 0.08, 0.1, 6000, m);
        if (s % 4 === 2) ch.forEach((n) => this.tone(hz(n + 12), t, len * 1.2, "square", 0.035, m, 3000));
        if (s % 2 === 0) this.tone(hz(ch[[0, 0, 2, 0, 1, 0, 2, 1][s / 2]] - 12), t, len * 1.5, "triangle", 0.22, m);
        const mel = [0, -1, 2, -1, 1, 2, -1, 0, 2, -1, -1, 1, 0, -1, 1, -1][s];
        if (mel >= 0 && bar % 4 >= 2) this.tone(hz(ch[mel] + 24), t, len * 1.6, "square", 0.04, m);
      } else {
        const walk = [0, 1, 2, 3];
        if (s % 4 === 0) this.tone(hz(ch[walk[s / 4]] - 12), t, len * 3.6, "triangle", 0.28, m, 900);
        if (s % 4 === 0 || s % 8 === 6) this.hit(t, 0.12, 0.05, 8000, m);
        if (s === 2 || s === 9) ch.forEach((n) => this.tone(hz(n + 12), t, len * 4, "sine", 0.06, m));
        if (s % 2 === 0 && Math.random() < 0.35) this.tone(hz(ch[Math.floor(Math.random() * 4)] + 24), t, len * 2.5, "sine", 0.08, m, 3000, 0.03);
      }
      this.step++;
      this.nextTime += len;
    }
  }

  update(speed: number, throttle: number, rain: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(42 + Math.abs(speed) * 4 + throttle * 12, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.05, t, 0.1);
    this.rainGain.gain.setTargetAtTime(rain * 0.07, t, 0.5);
  }

  silence() {
    if (!this.ctx) return;
    this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  }

  play(kind: "order" | "horn" | "crash" | "cash" | "bad" | "door" | "thunder" | "train" | "msg" | "pop" | "shot" | "siren" | "nitro") {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = this.sfx;
    if (kind === "order") [880, 1320].forEach((f, i) => this.tone(f, t + i * 0.12, 0.25, "sine", 0.18, s));
    if (kind === "horn") [392, 494].forEach((f) => this.tone(f, t, 0.45, "square", 0.08, s, 2000));
    if (kind === "crash") this.hit(t, 0.4, 0.6, 900, s, "lowpass");
    if (kind === "cash") [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, t + i * 0.07, 0.3, "triangle", 0.15, s));
    if (kind === "bad") this.tone(180, t, 0.22, "sawtooth", 0.1, s, 900);
    if (kind === "door") this.hit(t, 0.12, 0.5, 400, s, "lowpass");
    if (kind === "thunder") this.hit(t + 0.4, 2.2, 0.5, 220, s, "lowpass");
    if (kind === "train") [311, 370].forEach((f) => this.tone(f, t, 1.1, "sawtooth", 0.05, s, 900, 0.08));
    if (kind === "msg") this.tone(1175, t, 0.12, "sine", 0.1, s);
    if (kind === "pop") for (let i = 0; i < 6; i++) this.hit(t + i * 0.09 + Math.random() * 0.04, 0.08, 0.5, 1800 + Math.random() * 2000, s);
    if (kind === "shot") this.hit(t, 0.07, 0.25, 1200, s);
    if (kind === "siren") [660, 880, 660, 880].forEach((f, i) => this.tone(f, t + i * 0.28, 0.28, "square", 0.035, s, 1600));
    if (kind === "nitro") this.hit(t, 0.7, 0.35, 700, s);
  }
}
