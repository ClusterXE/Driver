// Радио и звуки.
// Радио играет только треки Cozy (src/assets/radio/): каждая станция — своя подборка.

const bundled = import.meta.glob("../assets/radio/*.{mp3,ogg,m4a,wav}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const TRACKS = Object.entries(bundled).map(([path, url]) => ({ name: path.split("/").pop()!.replace(/\.\w+$/, ""), url }));
const playlist = (...names: string[]) => names.flatMap((n) => TRACKS.filter((t) => t.name === n));
const STATIONS = [
  { name: "Cozy FM", freq: "92.4", files: [...TRACKS].sort(() => Math.random() - 0.5) },
  { name: "Cozy Утро", freq: "95.1", files: playlist("Wildflowers By The River", "Ducks In A Pond", "Sheep", "Pineapple Under The Sea") },
  { name: "Cozy Вечер", freq: "99.8", files: playlist("Evening Harmony", "Floating Dream", "What Clouds Are Made Of", "Fabric Of Life") },
  { name: "Cozy Улица", freq: "108.0", race: true, files: playlist("Pineapple Under The Sea", "Ducks In A Pond", "Wildflowers By The River") },
  { name: "Cozy Дрёма", freq: "104.5", files: playlist("Floating Dream", "What Clouds Are Made Of", "Sheep") },
].filter((s) => s.files.length);


export class GameAudio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private engineOsc!: OscillatorNode;
  private engineGain!: GainNode;
  private rainGain!: GainNode;
  private noise!: AudioBuffer;
  private player = typeof Audio !== "undefined" ? new Audio() : null;
  private track = 0;
  private ducked = false;

  private screechGain: GainNode | null = null;
  private screechTone: BiquadFilterNode | null = null;
  /** вторая дорожка из того же набора: сцена уличного концерта и гонки */
  private stage = typeof Audio !== "undefined" ? new Audio() : null;
  private stageLevel = 0;
  private stageOn = false;
  private stageSkipped = false;
  private hidden = false;
  private before: { station: number; track: number; playing: boolean } | null = null;

  station = 0;
  playing = false;
  volume = 0.6;
  muted = false;
  /** увеличивается при каждом действии пассажира/водителя с радио */
  changes = 0;

  get stations() {
    return STATIONS;
  }

  get hasTracks() {
    return !!STATIONS[this.station];
  }

  get nowPlaying() {
    return STATIONS[this.station]?.files[this.track]?.name ?? "тишина";
  }

  /** приглушить музыку, пока кто-то говорит */
  duck(on: boolean) {
    this.ducked = on;
    this.mix();
  }

  private mix() {
    const base = this.volume * (this.ducked ? 0.25 : 1);
    if (this.player) this.player.volume = Math.min(1, base);
    if (this.stage) this.stage.volume = Math.min(1, base * (0.35 + this.stageLevel * 0.65));
  }

  /**
   * Живая музыка рядом. Правило одно: в каждый момент звучит только одна дорожка —
   * пока слышно сцену, радио стоит на паузе и потом продолжает с того же места.
   */
  setStage(level: number) {
    const k = this.before ? 0 : Math.max(0, Math.min(1, level));
    if (k < 0.08) this.stageSkipped = false;
    // гистерезис, чтобы на границе слышимости дорожки не мигали
    const on = !this.stageSkipped && (this.stageOn ? k > 0.08 : k > 0.22);
    this.stageLevel = on ? k : 0;
    if (on !== this.stageOn) {
      this.stageOn = on;
      this.sync();
    } else if (on) this.mix();
  }

  /** привести обе дорожки в соответствие состоянию */
  private sync() {
    const files = STATIONS[this.station]?.files;
    if (this.stage) {
      if (this.stageOn && !this.hidden) {
        const t = TRACKS.find((q) => q.name === "Pineapple Under The Sea") ?? TRACKS[0];
        if (!this.stage.getAttribute("src")) this.stage.src = t.url;
        this.stage.loop = true;
        this.stage.muted = this.muted;
        this.player?.pause();
        void this.stage.play().catch(() => {});
      } else this.stage.pause();
    }
    if (this.player) {
      if (this.playing && files && !this.stageOn && !this.hidden) {
        if (!this.player.getAttribute("src")) this.player.src = files[this.track].url;
        this.player.muted = this.muted;
        void this.player.play().catch(() => {});
      } else this.player.pause();
    }
    this.mix();
  }

  /** вкладка свёрнута — всё замолкает */
  suspend() {
    this.hidden = true;
    this.sync();
    void this.ctx?.suspend().catch(() => {});
  }

  resume() {
    this.hidden = false;
    void this.ctx?.resume().catch(() => {});
    this.sync();
  }

  /** гоночная подборка: тот же набор, бодрее темп; после финиша радио возвращается */
  raceMusic(on: boolean) {
    if (!this.player) return;
    if (on && !this.before) {
      this.setStage(0);
      this.before = { station: this.station, track: this.track, playing: this.playing };
      this.station = STATIONS.findIndex((s) => s.race);
      this.track = Math.floor(Math.random() * STATIONS[this.station].files.length);
      this.playing = true;
      this.player.removeAttribute("src");
      this.apply();
      this.player.playbackRate = 1.14;
    } else if (!on && this.before) {
      Object.assign(this, this.before);
      this.before = null;
      this.player.removeAttribute("src");
      this.apply();
      this.player.playbackRate = 1;
    }
  }

  /** визг шин, 0..1 */
  screech(k: number) {
    if (!this.ctx || !this.screechGain || !this.screechTone) return;
    const t = this.ctx.currentTime;
    this.screechGain.gain.setTargetAtTime(k * 0.16, t, 0.05);
    this.screechTone.frequency.setTargetAtTime(1150 + k * 500 + Math.sin(t * 23) * 140, t, 0.03);
  }

  honk(vol: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const v = 0.1 * Math.max(0.2, Math.min(1, vol));
    for (const [at, dur] of [[0, 0.18], [0.24, 0.42]])
      for (const f of [330, 415]) this.tone(f, t + at, dur, "square", v, this.sfx, 1800);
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

    const squeal = ctx.createBufferSource();
    squeal.buffer = this.noise;
    squeal.loop = true;
    this.screechTone = ctx.createBiquadFilter();
    this.screechTone.type = "bandpass";
    this.screechTone.Q.value = 9;
    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;
    squeal.connect(this.screechTone).connect(this.screechGain).connect(this.sfx);
    squeal.start();

    if (this.player) this.player.onended = () => this.nextTrack();
  }

  dispose() {
    this.stage?.pause();
    this.player?.pause();
    void this.ctx?.close();
    this.ctx = null;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.value = m ? 0 : 1;
    if (this.player) this.player.muted = m;
    if (this.stage) this.stage.muted = m;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.music.gain.value = v * 0.5;
    this.mix();
  }

  toggle() {
    this.playing = !this.playing;
    this.changes++;
    this.apply();
  }

  tune(i: number) {
    const next = (i + STATIONS.length) % STATIONS.length;
    if (next !== this.station) {
      this.track = 0;
      this.player?.removeAttribute("src");
    }
    this.station = next;
    this.playing = true;
    this.changes++;
    this.apply();
  }

  nextTrack() {
    const files = STATIONS[this.station]?.files;
    if (!files || !this.player) return;
    this.track = (this.track + 1) % files.length;
    this.player.removeAttribute("src");
    this.apply();
  }

  /** действие с радио: выбор игрока важнее уличной сцены */
  private apply() {
    if (this.stageOn) {
      this.stageSkipped = true;
      this.stageOn = false;
      this.stageLevel = 0;
    }
    this.sync();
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
    this.screech(0);
  }

  play(kind: "order" | "horn" | "crash" | "cash" | "bad" | "door" | "thunder" | "train" | "msg" | "pop" | "shot" | "siren" | "nitro" | "boom" | "zap" | "level" | "roar" | "news") {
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
    if (kind === "boom") {
      this.hit(t, 1.1, 0.7, 260, s, "lowpass");
      this.tone(52, t, 0.7, "sine", 0.4, s);
    }
    if (kind === "zap") for (let i = 0; i < 5; i++) this.tone(700 + Math.random() * 1400, t + i * 0.04, 0.07, "sawtooth", 0.035, s, 3000);
    if (kind === "level") [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, t + i * 0.09, 0.45, "triangle", 0.16, s));
    if (kind === "roar") [58, 87, 63].forEach((f, i) => this.tone(f, t + i * 0.18, 1.4, "sawtooth", 0.16, s, 500, 0.2));
    if (kind === "news") [784, 784, 784, 1175].forEach((f, i) => this.tone(f, t + i * 0.16, i === 3 ? 0.7 : 0.14, "square", 0.06, s, 2500));
  }
}
