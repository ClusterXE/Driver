import { Races, isStreetNight } from "./racing";
import { Vendors } from "./vendors";
import { buildOutback } from "./outback";
import { DriftSmoke, driftStep, type DriftMode } from "./drift";
import { OFFERS, offerState } from "./offers";
import { addKarma } from "./karma";
import { Relics, RELICS, type RelicDef } from "./relics";
import { Transit } from "./transit";
import { buildWilds } from "./wilds";
import * as THREE from "three";
import { buildCar, cityMaterial, loadAssets, uniforms, type CarMesh } from "./assets";
import { GameAudio } from "./audio";
import { GARAGE, GARAGE_PAD, STATION, STATION_PAD, buildCity, type City } from "./city";
import { Crowd, person, type Person } from "./crowd";
import { Dialogue, roleOf } from "./dialogue";
import { CHALLENGES, Challenges } from "./challenges";
import { buildFlora } from "./flora";
import { addXp, levelIncome, tierLevel, UNLOCKS } from "./progress";
import { School } from "./school";
import { SPECIALS, STORIES, Special, type SpecialId } from "./specials";
import { Voice } from "./tts";
import { WONDER_TEXT, Wonders } from "./wonders";
import {
  BUSINESS, PROMO_MINUTES, promoCost, synergyBonus, synergyOn, SYNERGIES, CARS, companyRank, DRIVER_DAILY, DRIVER_NAMES, LICENSE_DAILY, PAX, UPGRADES, WEATHER, avgRating, driverIncome, hireCost, loadSave,
  makeOrder, newSave, officeCost, officeSlots, storeSave, timeInfo, type BizId, type Order, type SaveData, type UpgradeId, type WeatherId,
} from "./economy";
import { Environment } from "./environment";
import { CityLife, type CityEvent } from "./events";
import { Incidents, type SurpriseType } from "./incidents";
import { buildDecor, signBoard, type Decor } from "./decor";
import { MISSIONS, figure, type Mission } from "./missions";
import { Pursuit, type PursuitEvents } from "./pursuit";
import { RAMP_H, RAMP_LEN, RING_Y, Stunts, type Ramp } from "./stunts";
import { openSupport, type Dialog } from "./support";
import { BOUNDS, EDGES, NODES, groundHeight, RAIL_X, ROAD_HALF, X, Z, height, lightState, onCanalBridge, onRiverBridge, pointOn, RIVER, zoneOf } from "./map";
import {
  connector, endNode, findRoute, headingDir, lanePoints, makeSpot, legTangent, nextManeuver, orientSpot, project, trimAt,
  turnAngle, type Leg, type Maneuver, type Route, type Spot,
} from "./nav";
import { PAINTS, PARTS, TUNE_STAGES, applyLook, rewardsFor, tuned, type Slot } from "./cosmetics";
import { Path, Traffic } from "./traffic";
import { buildCountryside } from "./countryside";
import { QuestStory, callOptions, type Caller } from "./story";
import { STORIES_X } from "./storyData";
import { ROOF_SPOT, Rooftops } from "./rooftops";
import { Venues, VENUES, type Line, type VenueId } from "./venues";
import { INTRO, MISSION_VENUE, SCENES, SPECIAL_VENUE } from "./scenes";
import { Atmosphere } from "./atmosphere";
import { CONTRACTS, DISTRICTS, contractReward, districtIncome, districtMult, mastery, refillContracts, type DistrictId } from "./tycoon";

export type Phase = "toPickup" | "boarding" | "riding" | "leaving";
export type ControlMode = "full" | "turns";
export type TurnKind = "left" | "straight" | "right";
export type PhoneTab = "orders" | "quests" | "street";

export interface News {
  headline: string;
  text: string;
  /** кадр из игры */
  shot: string;
}

export interface ActiveMission {
  /** финальная сцена уже запущена */
  staged?: boolean;
  def: Mission;
  i: number;
  left: number | null;
  spot: Spot;
  hits: number;
}

export interface Penalty {
  text: string;
  total: number;
  count: number;
}

export interface Ride {
  order: Order;
  phase: Phase;
  score: number;
  log: Record<string, Penalty>;
  elapsed: number;
  timer: number;
  clean: number;
  goodTurns: number;
}

export interface Result {
  name: string;
  stars: number;
  fare: number;
  tip: number;
  log: Penalty[];
  comment: string;
}

export interface Toast {
  id: number;
  text: string;
  tone: "good" | "bad" | "info" | "warn";
  ttl: number;
}

export interface TurnPrompt {
  options: TurnKind[];
  recommended: TurnKind | null;
  chosen: TurnKind | null;
  dist: number;
  waiting: boolean;
}

interface Auto {
  leg: Leg;
  path: Path;
  connectorLen: number;
  /** позиция начала полосы вдоль участка (по ходу движения) */
  s0: number;
  options: Partial<Record<TurnKind, Leg>>;
  single: Leg | null;
  chosen: TurnKind | null;
  blocked: number;
  ghost: number;
  waiting: boolean;
}

const START = { x: -30, z: Z[3] + 2.4, h: Math.PI / 2 };
const CONTROL_KEY = "driver-control";
const SETTINGS_KEY = "driver-settings";
export interface Settings {
  quality: "high" | "low";
  zoom: number;
  volume: number;
  muted: boolean;
}
function loadSettings(): Settings {
  const base: Settings = { quality: "high", zoom: 1, volume: 0.6, muted: false };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
  } catch {
    return base;
  }
}

export class Game {
  audio = new GameAudio();
  voice = new Voice(
    () => this.audio.ctx,
    (on) => this.audio.duck(on),
    () => this.audio.muted,
  );
  chat = new Dialogue(
    (from, text, name) => {
      this.audio.play("msg");
      // голос — только от клиента в салоне или по уже принятому заданию
      if (from !== "sys" && (this.chat.story ? !!this.quest : this.chat.inCar)) {
        this.voice.say(text, from === "me" ? "driver" : roleOf(name), from === "me" ? "" : name);
        if (from === "pax") this.voice.mime(text);
      }
    },
    (kind) => {
      if (kind === "radioOn") this.audio.tune(this.audio.station + 1);
    },
  );
  save: SaveData = loadSave() ?? newSave();
  hasSave = !!loadSave();
  ready = false;
  error = "";
  mode: "menu" | "play" | "paused" = "menu";
  control: ControlMode = "full";
  weather: WeatherId = "clear";
  forecast: WeatherId = "cloudy";
  private weatherLeft = 130; // игровые минуты
  orders: Order[] = [];
  ride: Ride | null = null;
  result: Result | null = null;
  toasts: Toast[] = [];
  online = true;
  navStation = false;
  atStation = false;
  route: Route | null = null;
  maneuver: Maneuver | null = null;
  turnPrompt: TurnPrompt | null = null;
  phoneTab: PhoneTab = "orders";
  phoneBig = false;
  /** телефон свёрнут до узкой полоски */
  phoneMin = false;
  private nightTold = false;
  player = { x: START.x, z: START.z, h: START.h, vx: 0, vz: 0, speed: 0 };
  traffic!: Traffic;
  city!: City;
  life!: CityLife;
  crowd!: Crowd;
  incidents!: Incidents;
  wonders!: Wonders;
  challenges!: Challenges;
  special: Special | null = null;
  school: School | null = null;
  news: News | null = null;
  garageOpen = false;
  navGarage = false;
  atGarage = false;
  offroad = false;
  private flora!: Decor;
  private country!: ReturnType<typeof buildCountryside>;
  rooftops!: Rooftops;
  venues!: Venues;
  atmosphere!: Atmosphere;
  /** сначала нужно доехать до здания, где начнётся сцена */
  briefing: { venue: VenueId; title: string; lines: Line[]; done: () => void } | null = null;
  navRoof = false;
  private lastScene: VenueId | null = null;
  /** маршрут до челленджа, выбранного в телефоне */
  navPoint: Spot | null = null;
  /** персонаж спецзадания в правом нижнем углу */
  caller: Caller | null = null;
  quest: QuestStory | null = null;
  private callLeft = 0;
  private farewellT = 0;
  /** режим управления, отложенный на время задания */
  private savedControl: ControlMode | null = null;
  private verdictAsked = false;
  private callT = 260;
  shopOpen = false;
  trophyOpen = false;
  /** только что найденный предмет — показываем карточку */
  found: { def: RelicDef; ttl: number } | null = null;
  relics!: Relics;
  private transit!: Transit;
  private wilds!: ReturnType<typeof buildWilds>;
  dialog: Dialog | null = null;
  mission: ActiveMission | null = null;
  nitro = 100;
  boosting = false;
  /** внимание полиции, 0..100 */
  heat = 0;
  wanted: { t: number; bust: number; far: number } | null = null;
  driftScore = 0;
  private driftK = 0;
  private drifting = false;
  /** состояние кнопки дрифта */
  driftState: { mode: DriftMode; grace: number } = { mode: "off", grace: 0 };
  /** сенсорный экран: камера приподнята, чтобы машину не закрывали телефон и кнопки */
  private camLift = 0;
  private wheelAt: ({ x: number; z: number; t: number } | null)[] = [null, null];
  smoke!: DriftSmoke;
  races!: Races;
  vendors!: Vendors;
  private driftIdle = 0;
  private yawVel = 0;
  private air: { y: number; vy: number } | null = null;
  private lift = 0;
  private onRamp: Ramp | null = null;
  private bounce = 0;
  stunts!: Stunts;
  pursuit!: Pursuit;
  private decor!: Decor;
  private props = new THREE.Group();
  private supportT = 0;
  private support: (() => void) | null = null;
  private autoT = 0;
  private service_: Record<"fuel" | "repair", number | null> = { fuel: null, repair: null };
  private turnWait = 0;
  private jamSeen = new Set<number>();

  settings = loadSettings();
  private renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 800);
  env!: Environment;
  private car!: CarMesh;
  private carMat = cityMaterial();
  private headlights: THREE.SpotLight[] = [];
  private headGlow = new THREE.MeshBasicMaterial({ color: 0xfff4cc });
  private tailMat = new THREE.MeshBasicMaterial({ color: 0x661111 });
  private keys = new Set<string>();
  private pedal = { gas: 0, brake: 0, steer: 0 };
  private auto: Auto | null = null;
  private raf = 0;
  private last = 0;
  private time = 0;
  private listeners = new Set<() => void>();
  private version = 0;
  private emitT = 0;
  private saveT = 0;
  private orderT = 3 + Math.random() * 9;
  private routeT = 0;
  private bestDist = Infinity;
  private toastId = 1;
  private cooldown: Record<string, number> = {};
  private timers = { speed: 0, oncoming: 0, offroad: 0 };
  private accum = { income: 0, incomeMin: 0 };
  private camFocus = new THREE.Vector3(START.x, 0, START.z);
  private zoomIndex = 1;
  private viewSize = 29;
  private passenger: Person | null = null;
  private seenEvents = new Set<number>();
  private lastWeather: WeatherId = "clear";
  private marker = new THREE.Group();
  private routeArrows!: THREE.InstancedMesh;
  private host: HTMLElement;
  private disposed = false;

  constructor(host: HTMLElement) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(this.renderer.domElement);
    try {
      this.control = localStorage.getItem(CONTROL_KEY) === "turns" ? "turns" : "full";
    } catch {
      /* хранилище недоступно */
    }
    window.addEventListener("pointerup", this.menuMusic);
    window.addEventListener("keydown", this.menuMusic);
    this.load().catch((e) => {
      console.error(e);
      this.error = "Не удалось построить город. Перезагрузите страницу.";
      this.emit();
    });
  }

  /** браузер разрешает звук только после первого клика — тогда и включаем музыку в меню */
  private menuMusic = () => {
    window.removeEventListener("pointerup", this.menuMusic);
    window.removeEventListener("keydown", this.menuMusic);
    this.audio.init();
    if (!this.audio.playing) this.audio.tune(0);
    this.emit();
  };

  private async load() {
    this.chat.karma = () => this.save.karma;
    this.chat.seenStories = () => (this.save.stories ??= []);
    await loadAssets();
    if (this.disposed) return;
    this.city = buildCity();
    this.scene.add(this.city.group, this.marker);
    this.env = new Environment(this.scene, this.city);
    this.traffic = new Traffic(this.scene, this.city.barriers);
    this.traffic.setFleet(this.save.drivers.length);
    this.traffic.onHonk = (c) => {
      const d = Math.hypot(c.x - this.player.x, c.z - this.player.z);
      if (this.mode !== "play" || d > 24) return;
      this.audio.honk(1 - d / 30);
      if ((c.honked ?? 0) === 1 && !this.cooldown.honkNote) {
        this.cooldown.honkNote = 20;
        this.toast("Вам сигналят: освободите дорогу — или вас объедут", "info");
      }
    };
    this.crowd = new Crowd(this.scene);
    this.life = new CityLife(this.scene, this.city, this.crowd);
    this.incidents = new Incidents(this.scene, this.city, this.traffic);
    // въезды в гараж и на АЗС не должны застраиваться декором и кафе
    const keep = [GARAGE_PAD, STATION_PAD].map((p) => this.city.world.box(p.x0, p.x1, p.z0, Z[4] - ROAD_HALF));
    this.decor = buildDecor(this.city, this.crowd);
    this.country = buildCountryside(this.city);
    this.flora = buildFlora(this.city, this.crowd);
    [...keep, ...this.country.guards, ...this.city.guards].forEach((k) => this.city.world.remove(k));
    this.scene.add(this.country.group);
    this.wilds = buildWilds(this.city);
    this.scene.add(this.wilds.group);
    this.scene.add(buildOutback(this.city));
    this.transit = new Transit(this.scene);
    this.relics = new Relics(this.scene, this.save.relics ?? []);
    this.wonders = new Wonders(this.scene, this.crowd);
    this.stunts = new Stunts(this.scene);
    this.smoke = new DriftSmoke(this.scene);
    this.rooftops = new Rooftops(this.scene);
    this.venues = new Venues(this.scene, this.city.venues, groundHeight);
    this.atmosphere = new Atmosphere(this);
    this.pursuit = new Pursuit(this.scene);
    this.scene.add(this.decor.group, this.flora.group, this.props);
    this.challenges = new Challenges(this);
    this.races = new Races(this);
    this.vendors = new Vendors(this);
    this.buildPlayerCar();
    this.buildMarker();

    const arrow = new THREE.BufferGeometry();
    arrow.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.8, 0.7, 0, -0.2, 0.7, 0, -0.75, 0, 0, 0.8, 0.7, 0, -0.75, 0, 0, 0.25, 0, 0, 0.8, 0, 0, 0.25, -0.7, 0, -0.75, 0, 0, 0.8, -0.7, 0, -0.75, -0.7, 0, -0.2], 3));
    this.routeArrows = new THREE.InstancedMesh(arrow, new THREE.MeshBasicMaterial({ color: 0x3b9bff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }), 260);
    this.routeArrows.frustumCulled = false;
    this.routeArrows.count = 0;
    this.scene.add(this.routeArrows);

    window.addEventListener("resize", this.resize);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onVisibility);
    this.renderer.domElement.addEventListener("wheel", this.onWheel, { passive: true });
    this.resize();
    this.applySettings({});
    this.ready = true;
    this.raf = requestAnimationFrame(this.loop);
    this.emit();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onVisibility);
    window.removeEventListener("pointerup", this.menuMusic);
    window.removeEventListener("keydown", this.menuMusic);
    this.voice.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------- React ----------
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  emit() {
    this.version++;
    this.listeners.forEach((f) => f());
  }

  // ---------- Геттеры ----------
  get carDef() {
    const base = CARS.find((c) => c.id === this.save.car) ?? CARS[0];
    const car = tuned(base, this.save.looks[base.id]);
    const t = this.save.tune;
    const turbo = t.includes("turbo") ? 1.12 : 1;
    return { ...car, maxSpeed: car.maxSpeed * turbo, accel: car.accel * turbo * (t.includes("race_engine") ? 1.2 : 1), grip: car.grip * (t.includes("gravel") ? 1.18 : 1) };
  }
  get rating() {
    return avgRating(this.save.ratings.slice(-20));
  }
  get hour() {
    return this.save.minutes / 60;
  }
  get nitroCap() {
    return 100 * (1 + this.save.upgrades.nitro * 0.333) * (this.save.tune.includes("nitro2") ? 1.5 : 1);
  }
  get onHighway() {
    return this.player.x > 200;
  }
  get rank() {
    return companyRank(this.save);
  }
  private get armor() {
    return (1 - this.save.upgrades.armor * 0.2) * (this.save.tune.includes("cage") ? 0.65 : 1);
  }
  get kmh() {
    return Math.round(Math.abs(this.player.speed) * 3.6);
  }
  /** игровое время в секундах — по нему работают светофоры */
  get clockTime() {
    return this.time;
  }
  get target(): Spot | null {
    if (this.races?.active) return null;
    if (this.navRoof) return ROOF_SPOT;
    if (this.briefing && !this.navStation) return this.doorSpot(this.briefing.venue);
    if (this.navPoint) return this.navPoint;
    if (this.navStation) return STATION;
    if (this.navGarage) return GARAGE;
    if (this.special) return this.special.goal;
    if (this.challenges?.active) return this.challenges.goal;
    if (this.school?.goal) return this.school.goal;
    if (this.mission) return this.mission.spot;
    if (!this.ride) return null;
    return this.ride.phase === "toPickup" || this.ride.phase === "boarding" ? this.ride.order.pickup : this.ride.order.dropoff;
  }

  // ---------- Здания и сцены ----------
  private doorSpot(id: VenueId): Spot {
    const p = this.venues.entrance(id);
    const pr = project(p);
    return { ...makeSpot(pr.edge, pr.s), x: p.x, z: p.z, name: VENUES[id].name };
  }

  private speakLine = ([who, text]: Line) => {
    this.voice.stop();
    this.voice.say(text, who === "Вы" ? "driver" : roleOf(who), who);
    this.voice.mime(text);
    this.emit();
  };

  private playScene(id: VenueId, lines: Line[], done: () => void, hold = false, arrive?: () => void) {
    this.keys.clear();
    this.pedal = { gas: 0, brake: 0, steer: 0 };
    this.auto = null;
    this.air = null;
    this.lift = 0;
    this.voice.stop();
    this.lastScene = id;
    this.venues.play(id, this.player, {
      lines,
      hold,
      onArrive: () => {
        this.audio.play("door");
        arrive?.();
        this.emit();
      },
      onDone: () => {
        this.resetRoute();
        done();
        this.emit();
      },
    });
    this.emit();
  }

  nextLine() {
    this.venues.next(this.speakLine);
    this.emit();
  }

  /** сброс инерции и автопилота после переноса машины */
  resetDriving() {
    this.auto = null;
    this.air = null;
    this.lift = 0;
    this.yawVel = 0;
    this.rooftops.reset();
  }

  private checkArrivals() {
    const pl = this.player;
    const b = this.briefing;
    if (this.lastScene && !this.venues.atGate(this.lastScene, pl.x, pl.z) && Math.hypot(pl.x - this.venues.entrance(this.lastScene).x, pl.z - this.venues.entrance(this.lastScene).z) > 9) this.lastScene = null;
    if (!b || this.lastScene === b.venue || this.rooftops.roof || this.rooftops.flight) return;
    const spot = this.venues.entrance(b.venue);
    const near = Math.hypot(pl.x - spot.x, pl.z - spot.z) < 7 && Math.abs(pl.speed) < 12;
    if (!near && !this.venues.atGate(b.venue, pl.x, pl.z)) return;
    this.briefing = null;
    this.playScene(b.venue, b.lines, b.done);
  }

  // ---------- Действия ----------
  start(fresh: boolean) {
    if (!this.ready) return;
    if (fresh) {
      this.briefing = null;
      this.venues.cancel();
      this.garageOpen = false;
    }
    if (fresh) {
      this.races.abort();
      this.races.result = null;
      this.dropActivities();
      this.quest?.dispose();
      this.quest = null;
      this.caller = null;
      this.save = newSave();
      this.found = null;
      this.relics = this.relics.reset(this.scene, []);
      this.ride = null;
      this.result = null;
      this.orders = [];
      this.chat.clear();
      this.removePassenger();
      this.traffic.clearFleet();
      this.incidents.clear();
      this.weather = this.lastWeather = "clear";
      this.navStation = false;
      this.endMission();
      this.stopChase();
      this.stunts.clear();
      this.dialog = null;
      this.support = null;
      this.wonders.clear();
      this.voice.stop();
      this.heat = 0;
      this.nitro = 100;
      this.air = null;
      this.navRoof = false;
      this.navPoint = null;
      this.rooftops.reset();
      Object.assign(this.player, { x: START.x, z: START.z, h: START.h, vx: 0, vz: 0, speed: 0 });
      this.auto = null;
      this.buildPlayerCar();
    }
    this.hasSave = true;
    this.audio.init();
    this.audio.setVolume(this.settings.volume);
    this.audio.setMuted(this.settings.muted);
    if (!this.audio.playing) this.audio.tune(0);
    // радио могли «включить» до разрешения звука браузером — запускаем дорожку ещё раз
    else this.audio.resume();
    this.mode = "play";
    this.phoneTab = "orders";
    this.voice.load();
    this.camFocus.set(this.player.x, 0, this.player.z);
    this.resize();
    if (!this.save.school) {
      // возврат из меню посреди урока не должен начинать курс заново
      if (!this.school) this.beginSchool();
    } else this.toast(this.control === "turns" ? "Примите заказ — машина поедет сама, ваши только повороты" : "Смена началась! Примите заказ в телефоне", "info");
    storeSave(this.save);
    this.emit();
  }

  toMenu() {
    this.races.abort();
    this.audio.setStage(0);
    this.shopOpen = false;
    this.garageOpen = false;
    this.news = null;
    this.voice.stop();
    this.dialog = null;
    this.persist();
    this.audio.silence();
    this.mode = "menu";
    this.keys.clear();
    this.resize();
    this.emit();
  }

  setControl(mode: ControlMode) {
    if (mode === this.control) return;
    if (this.mode === "play" && (this.special || this.school || this.challenges.active)) return this.toast("Сейчас только ручное управление", "info");
    this.control = mode;
    this.auto = null;
    this.turnPrompt = null;
    this.keys.clear();
    this.pedal = { gas: 0, brake: 0, steer: 0 };
    try {
      localStorage.setItem(CONTROL_KEY, mode);
    } catch {
      /* хранилище недоступно */
    }
    if (this.mode === "play") this.toast(mode === "turns" ? "Автопилот: выбирайте только повороты" : "Ручное управление", "info");
    this.emit();
  }

  togglePause() {
    if (this.mode === "menu") return;
    this.voice.stop();
    this.mode = this.mode === "paused" ? "play" : "paused";
    if (this.mode === "paused") this.audio.silence();
    else this.audio.init(); // после звонка или сворачивания контекст звука нужно разбудить
    this.keys.clear();
    this.emit();
  }

  setTab(tab: PhoneTab) {
    this.phoneMin = false;
    this.phoneTab = tab;
    this.emit();
  }

  toast(text: string, tone: Toast["tone"] = "info") {
    this.toasts = [...this.toasts.slice(-1), { id: this.toastId++, text, tone, ttl: 3.2 }];
    this.emit();
  }

  /** Направление прибытия определяет сторону дороги — клиент всегда ждёт по правую руку */
  private orderSpots(o: Order) {
    const toPick = findRoute(this.player, this.player.h, o.pickup);
    orientSpot(o.pickup, toPick.arrive);
    const e = EDGES[o.pickup.edge];
    const p = pointOn(e, o.pickup.s);
    const heading = Math.atan2(p.dx * toPick.arrive, p.dz * toPick.arrive);
    orientSpot(o.dropoff, findRoute(p, heading, o.dropoff).arrive);
  }

  acceptOrder(id: number) {
    const o = this.orders.find((q) => q.id === id);
    if (!o || this.ride || this.mission || this.briefing || this.venues.cine) return;
    if (this.caller) this.dismissCaller();
    this.navPoint = null;
    this.navRoof = false;
    this.navStation = false;
    this.result = null;
    this.orderSpots(o);
    if (o.breakdown.some((b) => b.label === "По связям")) this.save.vipNext = false;
    this.ride = { order: o, phase: "toPickup", score: 5, log: {}, elapsed: 0, timer: 0, clean: 0, goodTurns: 0 };
    this.orders = [];
    this.spawnPassenger(o);
    this.chat.start(o);
    this.jamSeen.clear();
    this.resetRoute();
    this.phoneTab = "orders";
    this.toast(`Заказ принят: ${o.pickup.name}`, "good");
  }

  declineOrder(id: number) {
    this.orders = this.orders.filter((q) => q.id !== id);
    this.orderT = 4;
    this.emit();
  }

  cancelRide() {
    if (!this.ride) return;
    const onBoard = this.ride.phase === "riding";
    if (onBoard) this.save.ratings = [...this.save.ratings, 1].slice(-50);
    addKarma(this.save, onBoard ? -8 : -1);
    this.ride = null;
    this.voice.stop();
    this.chat.clear();
    this.removePassenger();
    this.orderT = 5;
    this.phoneTab = "orders";
    this.toast(onBoard ? "Поездка прервана — клиент ставит единицу" : "Заказ отменён. На рейтинг не влияет", onBoard ? "bad" : "info");
  }

  closeResult() {
    this.result = null;
    this.chat.clear();
    this.emit();
  }

  toggleOnline() {
    this.online = !this.online;
    if (!this.online) this.orders = [];
    this.emit();
  }

  setShop(open: boolean) {
    this.shopOpen = open;
    this.keys.clear();
    this.pedal = { gas: 0, brake: 0, steer: 0 };
    this.emit();
  }

  toggleAutoAccept() {
    this.save.autoAccept = !this.save.autoAccept;
    this.autoT = 0;
    if (this.save.autoAccept) {
      this.online = true;
      this.toast("Автоприём включён: заказы принимаются сами", "good");
    }
    this.persist();
  }

  buyBusiness(id: BizId) {
    const b = BUSINESS.find((q) => q.id === id)!;
    const lvl = this.save.business[id];
    if (lvl >= b.cost.length || !this.levelOk(tierLevel(lvl + 1)) || !this.pay(b.cost[lvl])) return;
    // копия: у старых сохранений объект мог быть общим
    this.save.business = { ...this.save.business, [id]: lvl + 1 };
    this.audio.play("cash");
    this.toast(`${b.name}: уровень ${lvl + 1}`, "good");
    for (const syn of SYNERGIES)
      if (syn.need[id] === lvl + 1 && synergyOn(this.save.business, syn)) {
        this.toast(`Связка «${syn.name}»: ${syn.desc}`, "good");
        this.stunts.burst(this.player.x, this.carY + 4, this.player.z, 200);
      }
    this.persist();
  }

  get passiveIncome() {
    const own = BUSINESS.reduce((a, b) => a + b.income[this.save.business[b.id]], levelIncome(this.save.level) + districtIncome(this.save));
    return Math.round((own + synergyBonus(this.save.business, "income")) * (this.save.promo > 0 ? 1.5 : 1));
  }

  buyDistrict(id: DistrictId) {
    const d = DISTRICTS.find((q) => q.id === id)!;
    const lvl = this.save.districts[id] ?? 0;
    if (lvl >= d.cost.length || !this.levelOk(tierLevel(lvl + 1)) || !this.pay(d.cost[lvl])) return;
    this.save.districts = { ...this.save.districts, [id]: lvl + 1 };
    this.audio.play("cash");
    this.toast(`${d.name}: уровень ${lvl + 1}`, "good");
    this.persist();
  }

  claimContract(id: string) {
    const active = this.save.contracts.find((q) => q.id === id);
    const def = CONTRACTS.find((q) => q.id === id);
    if (!active || !def || def.stat(this.save) - active.from < def.goal) return;
    const reward = contractReward(this.save, def);
    this.save.money += reward;
    this.save.contracts = this.save.contracts.filter((q) => q !== active);
    this.save.contractsDone++;
    this.gainXp(def.xp);
    refillContracts(this.save);
    this.audio.play("cash");
    this.toast(`Контракт «${def.name}»: +${reward} ₽`, "good");
    this.persist();
  }

  washCar() {
    if (this.save.clean >= 99 || !this.pay(this.washCost())) return;
    this.save.clean = 100;
    this.audio.play("cash");
    this.toast("Машина блестит: чаевые охотнее", "good");
    this.persist();
  }

  washCost() {
    return Math.ceil((100 - this.save.clean) * 4 * (1 - this.save.business.wash * 0.3));
  }

  /** ремонт и заправка прямо в гараже */
  garageService(kind: "fuel" | "repair") {
    const cost = Math.ceil(this.serviceCost(kind) * (this.atStation ? 1 : 0.6));
    if (cost <= 0 || !this.pay(cost)) return;
    if (kind === "fuel") this.save.fuel = 100;
    else this.save.health = 100;
    this.audio.play("cash");
    this.persist();
  }

  setSetup(carId: string, key: "gear" | "susp" | "tire", v: number) {
    if (!this.save.owned.includes(carId)) return;
    const look = this.save.looks[carId] ?? {};
    const setup = { gear: 0, susp: 0, tire: 0, ...look.setup, [key]: Math.max(-2, Math.min(2, v)) };
    this.save.looks = { ...this.save.looks, [carId]: { ...look, setup } };
    this.persist();
  }

  startPromo() {
    const cost = promoCost(this.save.level);
    if (this.save.promo > 0 || !this.pay(cost)) return;
    this.save.promo = PROMO_MINUTES;
    this.audio.play("cash");
    this.toast("Акция запущена: пассивный доход ×1.5, тариф +10%", "good");
    this.persist();
  }

  private levelOk(level: number) {
    if (this.save.level >= level) return true;
    this.toast(`Нужен ${level} уровень таксиста`, "bad");
    this.audio.play("bad");
    return false;
  }

  toggleGarageNav() {
    this.navPoint = null;
    this.navGarage = !this.navGarage;
    this.navStation = this.navRoof = false;
    this.resetRoute();
    this.emit();
  }

  openGarage() {
    if (this.ride || this.mission || this.special || this.briefing || this.challenges.active) return this.toast("Сначала завершите текущее дело", "bad");
    if (this.venues.cine) return;
    this.navGarage = false;
    this.leaveRoof();
    this.playScene("garage", [], () => {}, true, () => this.showGarage());
  }

  private showGarage() {
    this.garageOpen = true;
    this.navGarage = false;
    this.keys.clear();
    this.pedal = { gas: 0, brake: 0, steer: 0 };
    this.player.speed = this.player.vx = this.player.vz = 0;
    this.voice.stop();
    this.emit();
  }

  closeGarage() {
    this.garageOpen = false;
    this.venues.release();
    this.emit();
  }

  toggleStationNav() {
    this.navGarage = this.navRoof = false;
    this.navPoint = null;
    this.navStation = !this.navStation;
    this.resetRoute();
    this.emit();
  }

  resetRoute() {
    this.routeT = 0;
    this.bestDist = Infinity;
    // стоящая машина на автопилоте может сразу развернуться в сторону цели
    if (this.control === "turns" && Math.abs(this.player.speed) < 1) this.auto = null;
  }

  private pay(cost: number) {
    if (this.save.money < cost) {
      this.toast("Недостаточно денег", "bad");
      this.audio.play("bad");
      return false;
    }
    this.save.money -= cost;
    return true;
  }

  serviceCost(kind: "fuel" | "repair") {
    const need = 100 - (kind === "fuel" ? this.save.fuel : this.save.health);
    const own = kind === "fuel" ? 1 - this.save.business.station * 0.2 : 1;
    return Math.ceil(need * (kind === "fuel" ? 7 : 12) * (this.atStation ? 1 : 2) * own);
  }

  service(kind: "fuel" | "repair") {
    if (Math.abs(this.player.speed) > 1) return this.toast("Сначала остановитесь", "bad");
    const cost = this.serviceCost(kind);
    if (cost <= 0 || !this.pay(cost)) return;
    if (kind === "fuel") this.save.fuel = 100;
    else this.save.health = 100;
    this.audio.play("cash");
    this.toast(kind === "fuel" ? "Бак полный" : "Машина как новая", "good");
    if (this.atStation) this.navStation = false;
    this.persist();
  }

  /** заправка и ремонт сами: сначала предупреждение, потом списание с объяснением */
  private updateAutoService(dt: number) {
    if (this.special || this.school || this.races.active) return;
    for (const kind of ["fuel", "repair"] as const) {
      const value = kind === "fuel" ? this.save.fuel : this.save.health;
      const low = kind === "fuel" ? 20 : 45;
      let t = this.service_[kind];
      if (value >= low) {
        this.service_[kind] = null;
        continue;
      }
      const own = kind === "fuel" ? 1 - this.save.business.station * 0.2 : 1;
      const price = (kind === "fuel" ? 9 : 15) * own;
      if (t === null) {
        t = this.service_[kind] = 7;
        const cost = Math.ceil((100 - value) * price);
        this.notice(kind === "fuel" ? `Топлива ${Math.round(value)}%. Через 7 с вызовем авто-дозаправку, около ${cost} ₽` : `Кузов повреждён (${Math.round(value)}%). Через 7 с приедет авто-ремонт, около ${cost} ₽`);
        this.audio.play("msg");
      }
      if ((this.service_[kind] = t - dt) > 0) continue;
      // денег не хватает — берём сколько есть, но не меньше аварийного запаса в долг
      const need = 100 - value;
      const amount = Math.max(Math.min(need, Math.max(0, this.save.money) / price), Math.min(need, 30));
      const cost = Math.ceil(amount * price);
      this.save.money -= cost;
      if (kind === "fuel") this.save.fuel = Math.min(100, value + amount);
      else this.save.health = Math.min(100, value + amount);
      this.service_[kind] = null;
      this.audio.play("cash");
      this.notice(`Списано ${cost} ₽: ${kind === "fuel" ? "авто-дозаправка" : "авто-ремонт кузова"} (+${Math.round(amount)}%)${this.save.money < 0 ? ", часть в долг" : ""}`);
      this.persist();
    }
  }

  notice(text: string) {
    this.toasts = [...this.toasts.slice(-2), { id: this.toastId++, text, tone: "warn", ttl: 6 }];
    this.emit();
  }

  emergencyFuel() {
    this.save.money -= 600;
    this.save.fuel = Math.min(100, this.save.fuel + 25);
    this.toast("Техпомощь привезла 25% топлива (−600 ₽)", "info");
  }

  buyCar(id: string) {
    const def = CARS.find((c) => c.id === id)!;
    if (this.ride) return this.toast("Сначала завершите поездку", "bad");
    if (this.special || this.mission) return this.toast("Сначала завершите задание", "bad");
    if (!this.save.owned.includes(id)) {
      if (def.reward) return this.toast("Эту машину не купить — только заслужить", "bad");
      if (!this.levelOk(def.level ?? 1) || !this.pay(def.price)) return;
      this.save.owned.push(id);
      this.audio.play("cash");
    }
    this.save.car = id;
    this.buildPlayerCar();
    this.orders = [];
    this.toast(`Вы за рулём: ${def.name}`, "good");
    this.persist();
  }

  /** набор из магазина главного меню: платим только за то, чего ещё нет */
  buyOffer(id: string): boolean {
    const offer = OFFERS.find((o) => o.id === id);
    if (!offer) return false;
    const st = offerState(this.save, offer);
    if (st.status !== "available") return false;
    this.save.money -= st.price;
    this.save.owned = [...this.save.owned, ...st.newCars];
    this.save.parts = [...this.save.parts, ...st.newParts];
    if (offer.service) this.save.fuel = this.save.health = this.save.clean = 100;
    this.audio.init();
    this.audio.play("cash");
    this.equipOffer(id);
    return true;
  }

  /** поставить купленный набор; посреди заказа или задания машину не меняем */
  equipOffer(id: string): boolean {
    const offer = OFFERS.find((o) => o.id === id);
    if (!offer) return false;
    const busy = !!(this.ride || this.mission || this.special || this.school || this.briefing || this.races?.active || this.challenges?.active);
    if (offer.car && busy) {
      this.persist();
      return false;
    }
    if (offer.car && this.save.owned.includes(offer.car)) {
      if (this.save.car !== offer.car) this.orders = [];
      this.save.car = offer.car;
    }
    const car = this.save.car;
    this.save.looks = { ...this.save.looks, [car]: { ...this.save.looks[car], ...offer.look } };
    if (this.ready) this.buildPlayerCar();
    this.persist();
    return true;
  }

  buyUpgrade(id: UpgradeId) {
    const u = UPGRADES.find((q) => q.id === id)!;
    const lvl = this.save.upgrades[id];
    if (lvl >= u.cost.length || !this.levelOk(tierLevel(lvl + 1)) || !this.pay(u.cost[lvl])) return;
    this.save.upgrades = { ...this.save.upgrades, [id]: lvl + 1 };
    this.audio.play("cash");
    this.toast(`${u.name}: уровень ${lvl + 1}`, "good");
    this.persist();
  }

  hireDriver() {
    const n = this.save.drivers.length;
    if (n >= officeSlots[this.save.office]) return this.toast("Нет мест — расширьте офис", "bad");
    if (!this.pay(hireCost(n))) return;
    const name = DRIVER_NAMES[n % DRIVER_NAMES.length];
    this.save.drivers.push({ name, skill: 1 + Math.floor(Math.random() * 3), earned: 0 });
    this.traffic.setFleet(this.save.drivers.length);
    this.audio.play("cash");
    this.toast(`${name} выходит на линию!`, "good");
    this.persist();
  }

  trainDriver(i: number) {
    const d = this.save.drivers[i];
    if (!d || d.skill >= 5 || !this.pay(d.skill * 2000)) return;
    d.skill++;
    this.toast(`${d.name} повысил квалификацию`, "good");
    this.persist();
  }

  upgradeOffice() {
    const next = this.save.office + 1;
    if (next >= officeCost.length || !this.pay(officeCost[next])) return;
    this.save.office = next;
    this.audio.play("cash");
    this.toast("Офис расширен", "good");
    this.persist();
  }

  persist() {
    storeSave(this.save);
    this.emit();
  }

  // ---------- Ввод ----------
  pickDialog(i: number) {
    this.dialog?.options[i]?.pick();
    this.emit();
  }

  private showDialog = (d: Dialog | null) => {
    this.dialog = d;
    this.keys.clear();
    this.pedal = { gas: 0, brake: 0, steer: 0 };
    this.emit();
  };

  // ---------- Задания ----------
  private stageSpot(at: [number, number], name: string): Spot {
    const pr = project({ x: at[0], z: at[1] });
    const len = EDGES[pr.edge].len;
    const m = Math.min(11, len / 2);
    return { ...makeSpot(pr.edge, Math.max(m, Math.min(len - m, pr.s))), name };
  }

  startMission(id: string) {
    const def = MISSIONS.find((m) => m.id === id);
    if (!def || this.mission || this.special || this.briefing) return;
    if (this.ride) return this.toast("Сначала завершите поездку", "bad");
    this.stopChase();
    this.result = null;
    this.orders = [];
    this.navStation = this.navGarage = false;
    this.leaveRoof();
    this.navPoint = null;
    this.navRoof = false;
    if (this.chat.name !== def.client) this.chat.clear();
    this.chat.options = [];
    this.startStory(def.id, def.client, def.icon, def.title);
    this.mission = { def, i: 0, left: null, spot: this.stageSpot(def.stages[0].at, def.stages[0].place), hits: 0 };
    if (def.taxiFilm) this.buildPlayerCar();
    this.setupStage();
    this.phoneTab = "quests";
    this.audio.play("order");
    this.toast(`Задание: ${def.title}`, "good");
  }

  cancelMission() {
    if (!this.mission) return;
    this.endMission();
    this.dismissCaller();
    this.toast("Задание отменено", "info");
  }

  private setupStage() {
    this.verdictAsked = false;
    const m = this.mission!;
    const st = m.def.stages[m.i];
    m.spot = this.stageSpot(st.at, st.place);
    m.left = st.time ?? null;
    // последний этап заканчивается внутри здания
    const venue = m.i === m.def.stages.length - 1 ? MISSION_VENUE[m.def.id] : undefined;
    if (venue) {
      m.spot = this.doorSpot(venue);
      if (m.left !== null) m.left = Math.max(m.left, Math.round(Math.hypot(m.spot.x - this.player.x, m.spot.z - this.player.z) / 7) + 20);
    }
    this.props.clear();
    const curb = this.curbPoint(m.spot);
    const y = height(curb.x, curb.z);
    if (st.sign) {
      const s = signBoard(st.sign[0], st.sign[1]);
      s.position.set(curb.x, y, curb.z);
      s.rotation.y = Math.PI / 4;
      this.props.add(s);
    } else if (st.place.startsWith("Полицейский")) {
      const s = signBoard("ПОЛИЦИЯ", "#1e3a8a", "участок № 1");
      s.position.set(curb.x, y, curb.z);
      s.rotation.y = Math.PI / 4;
      this.props.add(s);
    }
    if (st.board) {
      const f = figure(m.def.figure);
      f.position.set(curb.x + 1.2, y + 0.1, curb.z + 1.2);
      f.rotation.y = Math.PI / 4;
      f.name = "client";
      this.props.add(f);
    }
    this.pursuit.clear();
    if (st.chase) {
      this.pursuit.spawn(st.chase.kind, st.chase.n, this.player, 36);
      this.audio.play("siren");
    }
    if (st.intro) this.say(st.intro, 0.6);
    this.resetRoute();
  }

  private say([who, line]: [string, string], delay = 0.3) {
    const client = this.mission?.def.client ?? who;
    this.chat.narrate(client, client.startsWith(who) ? line : `${who}: ${line}`, delay);
  }

  private endMission() {
    this.endStory();
    const film = this.mission?.def.taxiFilm;
    this.mission = null;
    this.props.clear();
    this.pursuit?.clear();
    if (film) this.buildPlayerCar();
    this.orderT = 5;
    this.resetRoute();
  }

  private failMission(reason: string) {
    this.toast(`Задание провалено: ${reason}`, "bad");
    this.audio.play("bad");
    this.quest?.finish(false);
    this.chat.narrate(this.mission!.def.client, "Эх... В другой раз получится.");
    this.endMission();
  }

  private winMission(reward: number) {
    const def = this.mission!.def;
    const first = !this.save.missionsDone.includes(def.id);
    const sum = Math.round(reward * (first ? 1 : 0.5)) + (this.quest?.finish(true) ?? 0);
    this.save.money += sum;
    if (first) this.save.missionsDone = [...this.save.missionsDone, def.id];
    this.save.story = "m:" + def.id;
    this.gainXp(first ? 140 : 70);
    this.stunts.burst(this.player.x, height(this.player.x, this.player.z) + 4, this.player.z, 260);
    this.audio.play("pop");
    this.audio.play("cash");
    this.toast(`${def.title} выполнено! +${sum} ₽`, "good");
    if (first) this.announceRewards(def.id);
    this.endMission();
    this.persist();
  }

  private announceRewards(id: string) {
    const list = rewardsFor(id);
    if (list.length) this.toast(`В гараже новый трофей: ${list.join(", ")}`, "good");
  }

  private verdict() {
    const m = this.mission!;
    const v = m.def.verdict!;
    const name = m.def.client;
    this.verdictAsked = true;
    this.chat.options = [];
    // честный водитель внимательнее к уликам и чаще угадывает
    const k = this.save.karma;
    const chance = k >= 12 ? 0.9 : k <= -12 ? 0.45 : 0.65;
    const wrong = v.options.map((_, i) => i).filter((i) => i !== v.correct);
    const chosen = Math.random() < chance ? v.correct : wrong[Math.floor(Math.random() * wrong.length)];
    this.chat.narrate(name, v.question, 1.2, v.options.map((label, i) => ({
      label,
      mood: 0,
      forced: i === chosen,
      action: () => {
        const win = i === v.correct;
        this.chat.narrate(name, win ? v.win : v.lose, 0.8);
        if (win) this.winMission(m.def.reward);
        else this.failMission("не тот подозреваемый");
      },
    })));
  }

  private updateMission(dt: number) {
    const m = this.mission;
    if (!m) return;
    const st = m.def.stages[m.i];
    if (m.left !== null && (m.left -= dt) <= 0) return this.failMission("время вышло");
    const p = pointOn(EDGES[m.spot.edge], m.spot.s);
    const d = Math.hypot(this.player.x - p.x, this.player.z - p.z);
    if (m.staged || this.navStation || this.air || d > (st.pass ? 10.5 : 8.5) || (!st.pass && Math.abs(this.player.speed) > 1.5)) return;
    if (st.board || st.drop) this.audio.play("door");
    else this.audio.play("order");
    const last = m.i + 1 >= m.def.stages.length;
    const venue = last ? MISSION_VENUE[m.def.id] : undefined;
    if (st.say && !venue) this.say(st.say);
    if (last) {
      const finish = () => {
        if (this.mission !== m) return;
        if (m.def.verdict) {
          m.left = null;
          if (!this.verdictAsked) this.verdict();
          return;
        }
        this.winMission(m.def.reward);
      };
      if (!venue) return finish();
      m.staged = true;
      m.left = null;
      this.pursuit.clear();
      this.props.clear();
      const lines: Line[] = [...(st.say ? [st.say] : []), ...SCENES[m.def.id]];
      return this.playScene(venue, lines, finish);
    }
    m.i++;
    this.setupStage();
    this.toast(`${m.def.stages[m.i].goal}`, "info");
  }

  // ---------- Полиция и погони ----------
  private offence(amount: number) {
    if (this.races.active) return;
    if (this.special || this.school || this.challenges.active) return;
    if (this.wanted || this.pursuit.alive || this.mission?.def.taxiFilm) return;
    this.heat = Math.min(100, this.heat + amount);
    if (this.heat < 100) return;
    this.wanted = { t: 0, bust: 0, far: 0 };
    this.pursuit.spawn("police", 2, this.player, 40);
    this.toast("Вас объявили в розыск! Уходите от погони или остановитесь", "bad");
    this.audio.play("siren");
    this.chat.react("police");
  }

  private stopChase() {
    this.wanted = null;
    this.heat = 0;
    this.pursuit?.clear();
  }

  private updateChase(dt: number) {
    const pl = this.player;
    this.pursuit.record(pl.x, pl.z);
    let shootout: PursuitEvents | null = null;
    if (this.mission && this.pursuit.list.some((c) => c.kind === "mafia"))
      shootout = {
        shot: () => this.audio.play("shot"),
        hit: () => {
          this.save.health = Math.max(5, this.save.health - 2 * this.armor);
        },
        down: (left, x, z) => {
          this.stunts.burst(x, height(x, z) + 2, z, 60);
          this.audio.play("crash");
          this.save.money += 200;
          this.toast(`Преследователь отстал (осталось ${left}) +200 ₽`, "good");
        },
      };
    this.pursuit.update(dt, this.time, pl, this.wanted ? 21 : 18, shootout, this.route?.points);
    const w = this.wanted;
    if (!w) {
      this.heat = Math.max(0, this.heat - 2.5 * dt);
      return;
    }
    w.t += dt;
    if (!this.cooldown.siren) {
      this.cooldown.siren = 1.4;
      this.audio.play("siren");
    }
    const gap = this.pursuit.gap;
    const slow = Math.abs(pl.speed) < 4;
    w.bust = !this.air && ((gap < 9 && slow) || gap < 3) ? w.bust + dt * (slow ? 1 : 0.4) : Math.max(0, w.bust - dt);
    w.far = gap > 62 ? w.far + dt : 0;
    if (w.bust > 1.8) {
      const fine = Math.min(Math.max(0, this.save.money), 900);
      this.save.money -= fine;
      this.penalize("police", "Задержание полицией", 1.5);
      this.chat.react("busted");
      this.toast(`Вас задержали. Штраф ${fine} ₽`, "bad");
      this.audio.play("bad");
      pl.vx = pl.vz = pl.speed = 0;
      this.stopChase();
      this.persist();
    } else if (w.far > 4 || (w.t > 70 && gap > 25)) {
      this.save.money += 300;
      this.chat.react("escaped");
      this.toast("Вы оторвались от погони! +300 ₽ от зрителей стрима", "good");
      this.stopChase();
    }
  }

  // ---------- Прыжки и дрифт ----------
  private ringBonus(x: number, z: number) {
    this.stunts.burst(x, height(x, z) + RING_Y + 1, z);
    this.audio.play("pop");
    this.save.jumps++;
    const sum = 250 + (this.ride?.phase === "riding" ? 150 : 0);
    this.save.money += sum;
    this.toast(`Сквозь кольцо! +${sum} ₽`, "good");
    const ride = this.ride;
    if (ride?.phase !== "riding") return;
    this.chat.react("jump");
    if (ride.order.type === "careful" || ride.order.type === "vip") this.penalize("jump", "Трюки с пассажиром", 0.3, 0.6);
    else ride.score = Math.min(5, ride.score + 0.2);
  }

  private updateDrift(dt: number, vf: number, vl: number) {
    const tires = this.save.upgrades.tires;
    if (Math.abs(vl) > 3.2 && Math.abs(vf) > 5) {
      this.driftScore += Math.abs(vl) * dt * 9;
      this.driftIdle = 0;
      this.nitro = Math.min(this.nitroCap, this.nitro + dt * (tires >= 3 ? 28 : 14));
    } else if (this.driftScore > 0 && (this.driftIdle += dt) > 0.6) {
      if (this.driftScore > 25) {
        const sum = Math.min(600, Math.max(10, Math.round((this.driftScore * 0.5 * (1 + tires * 0.5)) / 10) * 10));
        this.save.money += sum;
        this.save.drift = Math.max(this.save.drift, Math.round(this.driftScore));
        this.toast(`Дрифт ${Math.round(this.driftScore)} очков · +${sum} ₽`, "good");
        if (this.ride?.phase === "riding") {
          this.chat.react("drift");
          if (this.ride.order.type !== "hurry") this.penalize("drift", "Занос с пассажиром", 0.1 * this.comfortFactor(), 0.4);
        }
      }
      this.driftScore = 0;
    }
  }

  /** клубы из-под задних колёс и визг, пока машину несёт боком */
  private tyreFx(dt: number) {
    const pl = this.player;
    const vl = pl.vx * Math.cos(pl.h) - pl.vz * Math.sin(pl.h);
    const speed = Math.abs(pl.speed);
    const sideways = speed > 4 && Math.abs(vl) > 2.6;
    const amount = this.drifting ? Math.min(1, 0.55 + Math.abs(vl) / 12) : sideways ? Math.min(1, Math.abs(vl) / 8) : 0;
    this.audio.screech(this.air ? 0 : amount);
    const byButton = this.drifting;
    this.drifting = false;
    if (!amount || this.air) return;
    const color = this.save.tune.includes("smoke_color") ? (Math.sin(this.time * 2) > 0 ? 0xff4fd8 : 0x45e0ff) : 0xe9ecf0;
    const fx = Math.sin(pl.h);
    const fz = Math.cos(pl.h);
    for (const side of [-0.95, 0.95]) {
      const x = pl.x - fx * 1.5 + fz * side;
      const z = pl.z - fz * 1.5 - fx * side;
      const prev = this.wheelAt[side > 0 ? 1 : 0];
      // прошлая точка годится, только если колесо скользило и на предыдущем кадре
      if (prev && this.time - prev.t < 0.12) this.stunts.streak(prev.x, prev.z, x, z);
      this.wheelAt[side > 0 ? 1 : 0] = { x, z, t: this.time };
      if (Math.random() < amount * dt * 55) this.smoke.emit(x, this.carY + 0.35, z, color, pl.vx, pl.vz);
    }
    // управляемый дрифт кнопкой тоже приносит очки
    if (byButton) this.driftScore += amount * dt * 14;
  }

  private updateNitro(dt: number) {
    const want = (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")) && this.save.fuel > 0 && Math.abs(this.player.speed) > 1;
    const on = want && this.nitro > (this.boosting ? 0 : 12);
    if (on && !this.boosting) {
      this.audio.play("nitro");
      if (this.ride?.phase === "riding") this.chat.react("nitro");
    }
    this.boosting = on;
    this.nitro = on ? Math.max(0, this.nitro - 34 * dt) : Math.min(this.nitroCap, this.nitro + 4.5 * (1 + this.save.upgrades.nitro * 0.3) * dt);
    this.stunts.flames.visible = on;
  }

  /** полёт после трамплина: руль и тормоза не действуют */
  private fly(dt: number) {
    const pl = this.player;
    const a = this.air!;
    const px = pl.x;
    const pz = pl.z;
    a.vy -= 16 * dt;
    a.y += a.vy * dt;
    pl.x += pl.vx * dt;
    pl.z += pl.vz * dt;
    if (this.stunts.ringHit(px, pz, pl.x, pl.z, a.y)) this.ringBonus(pl.x, pl.z);
    if (a.y < 1.8) this.collide();
    if (a.y <= 0) {
      this.air = null;
      this.bounce = 0.35;
      this.save.health = Math.max(0, this.save.health - 0.4 * this.armor);
      this.audio.play("door");
      for (let i = 0; i < 8; i++) this.stunts.puff(pl.x, height(pl.x, pl.z) + 0.2, pl.z);
    }
    this.visual(dt, 0, 0, false);
  }

  setKey(code: string, down: boolean) {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  chooseTurn(kind: TurnKind) {
    if (!this.auto || !this.auto.options[kind]) return;
    this.auto.chosen = kind;
    if (this.turnPrompt) this.turnPrompt = { ...this.turnPrompt, chosen: kind };
    this.emit();
  }

  reply(i: number) {
    if (this.chat.selfAnswering) return;
    this.chat.choose(i);
    this.emit();
  }

  /** есть ли деталь: куплена или получена за задание */
  hasPart(id: string, reward?: string) {
    return reward ? this.save.missionsDone.includes(reward) : this.save.parts.includes(id);
  }

  /** поставить деталь или краску, при необходимости купив */
  equip(carId: string, key: Slot | "paint", id: string) {
    const item = key === "paint" ? PAINTS.find((p) => p.id === id) : PARTS.find((p) => p.id === id);
    if (!item || !this.save.owned.includes(carId)) return;
    const look = this.save.looks[carId] ?? {};
    const remove = key !== "paint" && look[key] === id;
    if (!remove && id !== "stock" && !this.hasPart(id, item.reward)) {
      if (item.reward) return this.toast("Это трофей — выполните задание", "bad");
      if (!this.pay(item.price)) return;
      this.save.parts = [...this.save.parts, id];
      this.audio.play("cash");
    }
    this.save.looks = { ...this.save.looks, [carId]: { ...look, [key]: remove ? undefined : id } };
    if (carId === this.save.car) this.buildPlayerCar();
    this.persist();
  }

  tuneCar(carId: string) {
    const look = this.save.looks[carId] ?? {};
    const next = TUNE_STAGES[(look.stage ?? 0) + 1];
    if (!next || !this.save.owned.includes(carId) || !this.pay(next.cost)) return;
    this.save.looks = { ...this.save.looks, [carId]: { ...look, stage: (look.stage ?? 0) + 1 } };
    this.audio.play("cash");
    this.toast(`Чип-тюнинг: ${next.name}`, "good");
    this.persist();
  }

  setPlate(carId: string, plate: string) {
    this.save.looks = { ...this.save.looks, [carId]: { ...this.save.looks[carId], plate: plate.slice(0, 9) } };
    if (carId === this.save.car) this.buildPlayerCar();
    this.persist();
  }

  horn() {
    const horn = this.save.looks[this.save.car]?.horn;
    if (horn === "hr_roar") this.audio.play("roar");
    else if (horn === "hr_wail") this.audio.play("siren");
    else this.audio.play("horn");
    if (horn === "hr_melody") [180, 360, 620].forEach((ms, i) => window.setTimeout(() => this.audio.play(i === 2 ? "horn" : "pop"), ms));
    if (this.school) this.school.honked = true;
    for (const p of this.crowd.people) if (Math.hypot(p.x - this.player.x, p.z - this.player.z) < 9) p.scare = 1.5;
    if (this.ride?.phase === "riding") this.chat.react("honk");
    else if (this.ride?.phase === "toPickup" && Math.hypot(this.player.x - this.ride.order.pickup.x, this.player.z - this.ride.order.pickup.z) < 30) this.chat.honkWaiting();
  }

  applySettings(patch: Partial<Settings>) {
    const s = (this.settings = { ...this.settings, ...patch });
    this.renderer.setPixelRatio(s.quality === "high" ? Math.min(window.devicePixelRatio, 1.5) : 0.85);
    const shadows = s.quality === "high";
    if (this.env && this.env.sun.castShadow !== shadows) this.env.sun.castShadow = shadows;
    this.zoomIndex = s.zoom;
    this.viewSize = [22, 29, 44][s.zoom];
    this.audio.volume = s.volume;
    this.audio.setVolume(s.volume);
    this.audio.setMuted(s.muted);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch {
      /* хранилище недоступно */
    }
    this.resize();
    this.emit();
  }

  cycleZoom(dir = 1) {
    // через настройки: иначе смена громкости сбрасывала бы масштаб
    this.applySettings({ zoom: (this.zoomIndex + dir + 3) % 3 });
  }

  private onKey = (e: KeyboardEvent) => {
    if (this.mode === "menu" || (e.target as HTMLElement)?.tagName === "INPUT") return;
    if (e.code.startsWith("Arrow") || e.code === "Space" || e.code === "Tab") e.preventDefault();
    if (e.code === "Escape" && this.races.workshopOpen) return this.toggleWorkshop(null);
    if (e.code === "Escape") return this.trophyOpen ? this.setTrophy(false) : this.news ? this.closeNews() : this.garageOpen ? this.closeGarage() : this.shopOpen ? this.setShop(false) : this.togglePause();
    if (this.mode !== "play" || this.venues.cine) return;
    if (this.dialog) {
      if (!e.repeat && /^Digit[1-9]$/.test(e.code)) this.pickDialog(+e.code.slice(5) - 1);
      return;
    }
    if (this.news || this.garageOpen) return;
    if (e.code === "KeyB" && !e.repeat) return this.setShop(!this.shopOpen);
    if (this.shopOpen) return;
    if (!e.repeat) {
      if (e.code === "KeyH") this.horn();
      else if (e.code === "KeyE") this.acceptChallenge();
      else if (e.code === "KeyC") this.cycleZoom();
      else if (e.code === "KeyJ") this.setTab("quests");
      else if (e.code === "KeyG") this.toggleRoofNav();
      else if (e.code === "KeyV") this.quest?.use();
      else if (e.code === "KeyP") this.togglePhone();
      else if (e.code === "KeyF" && this.control === "turns") this.setControl("full");
      else if (e.code === "KeyT") this.setControl(this.control === "full" ? "turns" : "full");
      else if (e.code === "KeyQ") {
        const tabs: PhoneTab[] = ["orders", "quests", "street"];
        this.setTab(tabs[(tabs.indexOf(this.phoneTab) + 1) % tabs.length]);
      } else if (e.code === "Tab") {
        this.phoneBig = !this.phoneBig;
        this.emit();
      } else if (/^Digit[1-4]$/.test(e.code)) this.reply(+e.code.slice(5) - 1);
      else if (e.code === "Enter") {
        if (this.result) this.closeResult();
        else if (this.orders[0]) this.acceptOrder(this.orders[0].id);
      } else if (e.code === "KeyM") {
        this.audio.toggle();
        this.emit();
      } else if (e.code === "KeyN") {
        this.audio.tune(this.audio.station + 1);
        this.emit();
      }
      if (this.control === "turns") {
        if (e.code === "KeyA" || e.code === "ArrowLeft") this.chooseTurn("left");
        if (e.code === "KeyD" || e.code === "ArrowRight") this.chooseTurn("right");
        if (e.code === "KeyW" || e.code === "ArrowUp") this.chooseTurn("straight");
      }
    }
    this.keys.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onBlur = () => this.keys.clear();
  /** свернули вкладку или позвонили на телефон: пауза и тишина */
  private onVisibility = () => {
    if (document.hidden) {
      this.keys.clear();
      if (this.mode === "play") this.togglePause();
      if (this.hasSave) storeSave(this.save);
      this.audio.suspend();
    } else this.audio.resume();
  };
  private onWheel = (e: WheelEvent) => {
    const next = Math.max(0, Math.min(2, this.zoomIndex + Math.sign(e.deltaY)));
    if (next !== this.zoomIndex && !this.cooldown.wheel) {
      this.cooldown.wheel = 0.2;
      this.cycleZoom(next - this.zoomIndex);
    }
  };

  private resize = () => {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    const aspect = w / h;
    const size = (this.mode === "menu" ? 74 : this.viewSize) * (aspect < 1 ? 1.25 : 1);
    this.camera.left = (-size * aspect) / 2;
    this.camera.right = (size * aspect) / 2;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    this.camLift = touch && this.mode !== "menu" ? size * (aspect < 1 ? 0.14 : 0.1) : 0;
    this.camera.top = size / 2 + this.camLift;
    this.camera.bottom = -size / 2 + this.camLift;
    this.camera.updateProjectionMatrix();
  };

  // ---------- Объекты ----------
  get carBody() {
    return this.car.body;
  }

  private buildPlayerCar() {
    if (this.car) this.scene.remove(this.car.group);
    const film = !!this.mission?.def.taxiFilm;
    this.car = buildCar(film ? "car_sedan" : this.carDef.model, this.carMat);
    if (film) {
      // перекрашиваем синий кузов в белый
      this.car.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry.getAttribute("color")) return;
        mesh.geometry = mesh.geometry.clone();
        const c = mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
        for (let i = 0; i < c.count; i++)
          if (c.getZ(i) > c.getX(i) * 1.3 && c.getZ(i) > 0.12) c.setXYZ(i, 0.82, 0.84, 0.86);
      });
      const white = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
      const add = (sx: number, sy: number, sz: number, x: number, y: number, z: number, m: THREE.Material = white) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
        mesh.position.set(x, y, z);
        this.car.body.add(mesh);
      };
      add(2.6, 0.12, 0.6, 0, 2.05, -2);
      add(0.12, 0.55, 0.2, -0.8, 1.75, -2);
      add(0.12, 0.55, 0.2, 0.8, 1.75, -2);
      add(0.9, 0.1, 1.2, -1.45, 0.75, -0.2);
      add(0.9, 0.1, 1.2, 1.45, 0.75, -0.2);
      add(0.9, 0.3, 0.35, 0, 2.35, -0.2, new THREE.MeshBasicMaterial({ color: 0xffd23b }));
    }
    if (!film) applyLook(this.car, this.save.looks[this.save.car]);
    if (!film && this.save.tune.includes("neon_tokyo")) {
      const glow = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
      for (const [color, z] of [[0xff2bd6, 1.1], [0x26f0ff, -1.1]]) {
        const pool = new THREE.Mesh(new THREE.CircleGeometry(1.9, 24).rotateX(-Math.PI / 2), glow(color, 0.38));
        pool.position.set(0, 0.12, z);
        this.car.group.add(pool);
      }
      for (const [x, color] of [[-1.25, 0xff2bd6], [1.25, 0x26f0ff]]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.6), glow(color, 1));
        bar.position.set(x, 0.42, 0);
        this.car.body.add(bar);
      }
    }
    this.headlights = [];
    for (const sx of [-0.7, 0.7]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.12), this.headGlow);
      lamp.position.set(sx, 0.95, 2.02);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.2, 0.12), this.tailMat);
      tail.position.set(sx, 1, -2.02);
      const light = new THREE.SpotLight(0xfff0c0, 0, 34, 0.55, 0.6, 1.2);
      light.position.set(sx, 1.4, 1.9);
      light.target.position.set(sx * 1.6, -0.6, 14);
      this.car.body.add(lamp, tail);
      this.car.group.add(light, light.target);
      this.headlights.push(light);
    }
    if (this.stunts) this.car.body.add(this.stunts.flames);
    this.scene.add(this.car.group);
  }

  private buildMarker() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x35e08a, transparent: true, opacity: 0.9, depthWrite: false });
    // уголки разметки и стрелка-указатель
    const corners = new THREE.Group();
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const a = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.34), mat);
        a.position.set(sx * 1.8, 0, sz * 2.33);
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 1.4), mat);
        b.position.set(sx * 2.33, 0, sz * 1.8);
        corners.add(a, b);
      }
    corners.position.y = 0.25;
    // кристалл над точкой, как в Sims: гранёный, светится
    const pin = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshPhongMaterial({ color: 0x35e08a, emissive: 0x1c8f52, shininess: 90, flatShading: true, transparent: true, opacity: 0.93 }));
    gem.scale.y = 1.75;
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g2 = cv.getContext("2d")!;
    const grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,0.85)");
    grad.addColorStop(0.4, "rgba(255,255,255,0.28)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g2.fillStyle = grad;
    g2.fillRect(0, 0, 64, 64);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), color: 0x35e08a, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(5.5);
    pin.add(gem, halo);
    this.marker.add(corners, pin);
  }

  private curbPoint(s: Spot) {
    const e = EDGES[s.edge];
    const p = pointOn(e, s.s);
    const off = (e.kind === "street" || e.kind === "road" ? 6 : 3.3) * s.side;
    return { x: p.x - p.dz * off, z: p.z + p.dx * off };
  }

  private spawnPassenger(o: Order) {
    this.removePassenger();
    const p = this.curbPoint(o.pickup);
    this.passenger = person(p.x, p.z, { pose: "wave", free: true, color: 0xffb020, scale: 1.12, sign: undefined });
    this.crowd.add(this.passenger);
  }

  private removePassenger() {
    if (this.passenger) this.crowd.remove([this.passenger]);
    this.passenger = null;
  }

  // ---------- Оценка ----------
  private penalize(key: string, text: string, amount: number, cap = 5) {
    const r = this.ride;
    if (!r || r.phase !== "riding") return; // до посадки и после высадки оценка не меняется
    r.clean = 0;
    addKarma(this.save, key === "red" ? -2 : key === "courier" || key === "ped" ? -5 : key === "late" ? -0.5 : -1);
    const cur = r.log[key] ?? { text, total: 0, count: 0 };
    const add = Math.min(amount, cap - cur.total);
    cur.count++;
    cur.total += add;
    r.log[key] = cur;
    if (add <= 0) return;
    r.score = Math.max(1, r.score - add);
    this.toast(`−${add.toFixed(1)} балла · ${text}`, "bad");
  }

  private comfortFactor() {
    return this.ride ? Math.max(0.5, Math.min(1.4, PAX[this.ride.order.type].comfort)) : 1;
  }

  private finishRide() {
    const r = this.ride!;
    const o = r.order;
    const p = PAX[o.type];
    const mood = this.chat.mood;
    const clean = !Object.values(r.log).some((l) => l.total > 0);
    const stars = Math.max(1, Math.min(5, Math.round(r.score + (mood >= 80 ? 0.3 : mood <= 20 ? -0.35 : 0))));
    const w = WEATHER[this.weather];
    const bonus = w.tip * (1 + (w.tip > 1 ? this.save.upgrades.climate * 0.15 : 0) + (this.audio.playing ? this.save.upgrades.audio * 0.08 : 0));
    const chance = stars <= 2 ? 0 : (0.82 + this.save.clean * 0.0028) * p.tip * ((stars - 2) / 3) * bonus * (0.5 + mood / 100) * (1 + this.save.business.wash * 0.08 + this.save.business.cafe * 0.1 + synergyBonus(this.save.business, "tip") + this.save.upgrades.interior * 0.1);
    let tip = 0;
    if (Math.random() < chance)
      tip = Math.round((o.fare * (0.07 + Math.random() * 0.2 + r.goodTurns * 0.008) * (stars / 5) * bonus * (0.6 + mood / 140)) / 10) * 10;
    let fare = o.fare;
    const log = Object.values(r.log).filter((l) => l.total > 0);
    // единственный денежный штраф в игре — за поездку на 1–2
    if (stars <= 2) {
      fare = Math.round(fare * 0.7);
      log.push({ text: "Удержано 30% тарифа", total: 0, count: 1 });
    }
    this.save.money += fare + tip;
    this.save.tips += tip;
    this.save.rides++;
    this.save.ratings = [...this.save.ratings, stars].slice(-50);
    addKarma(this.save, stars >= 5 ? 3 : stars === 4 ? 1 : stars <= 2 ? -3 : 0);
    if (clean) addKarma(this.save, 2);
    this.chat.finish(stars, tip);
    const comment = this.chat.messages.filter((m) => m.from === "pax").pop()?.text ?? "";
    this.result = { name: o.name, stars, fare, tip, log, comment };
    this.ride = null;
    this.gainXp(stars * 7 + (stars === 5 ? 12 : 0) + (clean ? 8 : 0) + Math.round(o.distance / 20));
    this.orderT = 6;
    this.autoT = 0;
    this.phoneTab = "orders";
    this.audio.play("cash");
    this.toast(`+${fare + tip} ₽ · оценка ${stars} из 5`, "good");
    if (stars <= 3 && Math.random() < (stars <= 2 ? 1 : 0.75)) {
      const faults = { ...r.log };
      const result = this.result;
      this.supportT = 2.2;
      this.support = () =>
        openSupport({ name: o.name, stars, fare, money: this.save.money, faults }, this.showDialog, (v) => {
          const fixed = Math.min(5, stars + v.stars);
          const last = this.save.ratings.lastIndexOf(stars);
          if (last >= 0) this.save.ratings = this.save.ratings.map((q, i) => (i === last ? fixed : q));
          if (result) result.stars = fixed;
          this.save.money += v.money;
          this.persist();
        });
    } else if (Math.random() < 0.2) this.callT = Math.min(this.callT, 5);
    this.persist();
  }

  private updateRide(dt: number) {
    const r = this.ride;
    const pl = this.player;
    if (!r) return;
    const o = r.order;
    const stopped = Math.abs(pl.speed) < 1.2;
    const reached = (s: Spot) => {
      const p = pointOn(EDGES[s.edge], s.s);
      return Math.hypot(pl.x - p.x, pl.z - p.z) < 8.5;
    };
    if (r.phase === "toPickup") {
      r.elapsed += dt;
      if (r.elapsed > 150) {
        this.toast(`${o.name} не дождался и отменил заказ`, "bad");
      addKarma(this.save, -2);
        this.cancelRide();
        return;
      }
      if (stopped && !this.navStation && reached(o.pickup)) {
        r.phase = "boarding";
        r.timer = 0;
        if (this.passenger) {
          this.passenger.pose = "walk";
          this.passenger.once = true;
          this.passenger.path = [{ x: this.passenger.x, z: this.passenger.z }, { x: pl.x, z: pl.z }];
          this.passenger.seg = 1;
          this.passenger.speed = 6;
        }
      }
    } else if (r.phase === "boarding" || r.phase === "leaving") {
      r.timer += dt;
      pl.vx *= 0.8;
      pl.vz *= 0.8;
      if (r.timer > 1.5) {
        this.audio.play("door");
        if (r.phase === "leaving") {
          const left = this.passenger;
          this.passenger = null;
          if (left) setTimeout(() => this.crowd.remove([left]), 5000);
          this.finishRide();
        } else {
          r.phase = "riding";
          r.elapsed = 0;
          this.removePassenger();
          this.chat.board(o, this.weather, this.hour);
          this.tellAbout();
          this.seenEvents.clear();
          this.toast(`${o.name} в машине. Маршрут: ${o.dropoff.name}`, "info");
          this.resetRoute();
        }
      }
    } else {
      r.elapsed += dt;
      r.clean += dt * (Math.abs(pl.speed) > 4 ? 1 : 0);
      if (r.clean > 11) {
        r.clean = 0;
        r.score = Math.min(5, r.score + 0.1);
        this.chat.react("smooth");
      }
      if (r.elapsed > o.eta && !r.log.late) {
        this.penalize("late", "Опоздание", o.type === "hurry" ? 0.8 : 0.3);
        this.chat.react("late");
      }
      if (stopped && !this.navStation && reached(o.dropoff)) {
        r.phase = "leaving";
        r.timer = 0;
        const curb = this.curbPoint(o.dropoff);
        this.passenger = person(pl.x, pl.z, { pose: "walk", free: true, color: 0xffb020, scale: 1.12, path: [{ x: pl.x, z: pl.z }, curb], seg: 1, speed: 4, once: true });
        this.crowd.add(this.passenger);
      }
    }
  }

  private addMileage(m: number) {
    const s = this.save;
    s.mileage[s.car] = (s.mileage[s.car] ?? 0) + m;
    const mud = this.offroad ? 4 : this.weather === "rain" || this.weather === "storm" ? 2.5 : this.weather === "snow" ? 2 : 1;
    s.clean = Math.max(0, s.clean - m * 0.004 * mud);
  }

  // ---------- Ручное вождение ----------
  private drive(dt: number) {
    if (this.rooftops.flight) return this.flyRoof(dt);
    if (this.air) return this.fly(dt);
    const pl = this.player;
    const def = this.carDef;
    const up = this.save.upgrades;
    const k = (...c: string[]) => c.some((q) => this.keys.has(q));
    const gas = k("KeyW", "ArrowUp");
    const back = k("KeyS", "ArrowDown");
    const steerIn = (k("KeyA", "ArrowLeft") ? 1 : 0) - (k("KeyD", "ArrowRight") ? 1 : 0);
    const hand = k("Space");
    this.driftState = driftStep(this.driftState, k("KeyF"), steerIn, pl.vx * Math.sin(pl.h) + pl.vz * Math.cos(pl.h), dt);
    const driftKey = this.driftState.mode === "drift";
    const unsettled = this.driftState.mode === "unsettle";
    this.pedal.gas = gas ? Math.min(1, this.pedal.gas + dt * 1.8) : 0;
    this.pedal.brake = back ? Math.min(1, this.pedal.brake + dt * 1.6) : 0;
    this.pedal.steer += (steerIn - this.pedal.steer) * Math.min(1, dt * 9);

    const fx = Math.sin(pl.h);
    const fz = Math.cos(pl.h);
    let vf = pl.vx * fx + pl.vz * fz;
    let vl = pl.vx * fz - pl.vz * fx;
    const prevVf = vf;

    const grip = (1 - (1 - WEATHER[this.weather].grip) * 0.8) * this.incidents.grip(pl.x, pl.z);
    const power = this.save.fuel > 0 || this.special ? 1 : 0;
    const pr = project(pl);
    const kind = EDGES[pr.edge].kind;
    const inPad = pl.x > STATION_PAD.x0 && pl.x < STATION_PAD.x1 && pl.z > STATION_PAD.z0 && pl.z < STATION_PAD.z1;
    const roofed = !!this.rooftops.roof;
    const offroad = !roofed && !inPad && pr.dist > (kind === "street" ? ROAD_HALF + 0.8 : 3.8);
    const film = this.mission?.def.taxiFilm ? 1.12 : 1;
    const sp = this.special;
    const mul = sp?.speedMul ?? 1;
    this.offroad = offroad;
    let maxV = this.save.health > 5 || sp ? def.maxSpeed * film * mul * (kind === "road" ? 1.2 : 1) * (this.boosting ? 1.35 : 1) : 6;
    if (offroad && !sp?.phase) maxV = Math.min(maxV, this.save.tune.includes("rally_susp") ? 22 : def.model === "x_monster" || def.model === "x_pickup" ? 19 : this.races.active ? 14 : 11);
    if (roofed) maxV = Math.min(maxV, 16);
    const accel = def.accel * mul * (1 + up.engine * 0.1) * (0.6 + grip * 0.4) * (this.boosting ? 2.1 : 1);
    const brake = def.brake * (1 + up.brakes * 0.12) * grip;
    let braking = 0;
    // занос: пробел с повёрнутым рулём на скорости
    const slide = (hand && steerIn !== 0 && vf > 7) || driftKey;
    this.driftK = slide ? 1 : Math.max(0, this.driftK - dt * (1.3 + up.tires * 0.25));
    this.drifting = driftKey && !roofed;
    if (this.boosting && !gas && !back && vf < maxV) vf += accel * 0.6 * dt;
    if (gas) {
      if (vf < -0.5) braking = brake * 0.7;
      else if (vf < maxV) vf += accel * this.pedal.gas * power * (1 - (vf / maxV) * 0.55) * dt;
      else vf -= 6 * dt;
    }
    if (back) {
      if (vf > 0.5) braking = brake * (0.3 + 0.45 * this.pedal.brake);
      else if (vf > -6) vf -= accel * 0.6 * this.pedal.brake * power * dt;
    }
    // кнопка дрифта держит тягу: машину несёт боком, но она не останавливается
    if (driftKey && !back && vf < maxV * 0.92) vf += accel * 0.55 * dt;
    if (hand) braking = Math.max(braking, brake * (slide ? 0.1 : 0.9));
    const drag = (gas || back ? 0.25 : 2.2) + Math.abs(vf) * 0.04;
    const dec = (braking + drag) * dt;
    vf = Math.abs(vf) <= dec ? 0 : vf - Math.sign(vf) * dec;

    const turn = 2.5 / (1 + Math.abs(vf) / 22);
    let yaw = this.pedal.steer * turn * THREE.MathUtils.clamp(vf / 5.5, -1, 1) * (1 + this.driftK * (driftKey ? 0.75 : 0.4));
    // не даём развернуться волчком
    const slip = Math.atan2(Math.abs(vl), Math.abs(vf) + 0.1);
    const maxSlip = driftKey ? 0.85 : 0.6;
    if (slip > maxSlip && yaw * vl < 0) yaw *= Math.max(0.08, 1 - (slip - maxSlip) * 2.5);
    // помощь: выравнивание по дороге, когда руль отпущен
    if (!roofed && !steerIn && !unsettled && Math.abs(vf) > 1 && pr.dist < 7 && this.driftK < 0.2) {
      const road = Math.atan2(pr.dx, pr.dz);
      let diff = Math.atan2(Math.sin(road - pl.h), Math.cos(road - pl.h));
      if (Math.abs(diff) > Math.PI / 2) diff = Math.atan2(Math.sin(diff + Math.PI), Math.cos(diff + Math.PI));
      if (Math.abs(diff) < 0.35) yaw += diff * 2.4 * Math.min(1, Math.abs(vf) / 6);
    }
    // инерция: кузов не меняет направление мгновенно
    // дрифт на прямой: корму водит из стороны в сторону, но в занос машина не срывается
    if (unsettled) yaw += Math.sin(this.time * 8.5) * 0.3 * THREE.MathUtils.clamp(vf / 16, 0.35, 1);
    this.yawVel += (yaw - this.yawVel) * Math.min(1, dt * (this.driftK > 0.2 ? 5 : 10));
    yaw = this.yawVel;
    pl.h += yaw * dt;
    // в заносе кузов поворачивается, а машина по инерции летит прежним курсом
    const slide2 = yaw * dt * (vf > 3 ? 0.06 + this.driftK * 0.8 : 0);
    const cos = Math.cos(slide2);
    const sin = Math.sin(slide2);
    [vf, vl] = [vf * cos + vl * sin, vl * cos - vf * sin];
    const keep = Math.exp(-def.grip * grip * (1 - this.driftK * 0.75) * dt);
    // часть бокового скольжения возвращается в ход, чтобы занос не тормозил намертво
    if (this.driftK > 0 && vf > 0) vf += Math.abs(vl) * (1 - keep) * 0.85;
    vl *= keep;
    const nfx = Math.sin(pl.h);
    const nfz = Math.cos(pl.h);
    pl.vx = nfx * vf + nfz * vl;
    pl.vz = nfz * vf - nfx * vl;
    const prevX = pl.x;
    const prevZ = pl.z;
    pl.x += pl.vx * dt;
    pl.z += pl.vz * dt;
    pl.speed = vf;
    const rig = this.save.looks[def.id]?.setup;
    // бензин тратится только под нагрузкой: стоя и накатом бак не пустеет
    if (!sp && !this.races.active && (gas || back || driftKey || unsettled) && Math.abs(vf) > 0.8) this.save.fuel = Math.max(0, this.save.fuel - Math.abs(vf) * dt * def.fuel * (1 - up.tank * 0.18) * (1 + (rig?.tire ?? 0) * 0.07));
    this.addMileage(Math.abs(vf) * dt);

    if (sp?.phase) {
      // фазовый преобразователь: стены и машины не помеха, но из города не уехать
      pl.x = Math.max(BOUNDS.x0 + 6, Math.min(BOUNDS.x1 - 6, pl.x));
      pl.z = Math.max(BOUNDS.z0 + 6, Math.min(BOUNDS.z1 - 6, pl.z));
    } else if (roofed) {
      const hit = this.rooftops.clamp(pl);
      if (hit > 5) this.impact(hit, "wall");
    } else this.collide();
    this.updateDrift(dt, vf, vl);
    if (this.rooftops.tryLaunch(pl.x, pl.z, pl.speed)) {
      this.navRoof = false;
      this.lift = 0;
      this.onRamp = null;
      this.audio.play("pop");
      this.stunts.burst(pl.x, (this.rooftops.y ?? 0) + 1, pl.z, 60);
      this.chat.react("jump");
      this.resetRoute();
      return this.visual(dt, 0, 0, gas);
    }
    if (roofed) return this.visual(dt, yaw, braking, gas);
    // трамплины
    const up2 = this.stunts.under(pl.x, pl.z);
    if (up2) {
      this.onRamp = up2.ramp;
      this.lift = (RAMP_H * up2.along) / RAMP_LEN;
    } else if (this.onRamp) {
      const ramp = this.onRamp;
      const dot = pl.vx * ramp.dx + pl.vz * ramp.dz;
      if (this.stunts.local(ramp, pl.x, pl.z).along > RAMP_LEN && dot > 6) {
        this.air = { y: this.lift, vy: THREE.MathUtils.clamp(dot * 0.6, 4, 9) };
        const k = dot > 10 ? Math.max(1, 18 / dot) : 1;
        pl.vx *= k;
        pl.vz *= k;
      }
      this.onRamp = null;
      this.lift = 0;
    }
    this.judge(dt, prevX, prevZ, vf, prevVf, braking, yaw, hand, offroad);
    this.visual(dt, yaw, braking, gas);
  }

  /** высота колёс над уровнем моря */
  get carY() {
    const floor = this.rooftops?.y ?? this.venues?.floorAt(this.player.x, this.player.z) ?? null;
    return floor ?? height(this.player.x, this.player.z) + (this.air?.y ?? this.lift);
  }

  private flyRoof(dt: number) {
    const landed = this.rooftops.fly(dt, this.player);
    if (Math.random() < dt * 20) this.stunts.puff(this.player.x, this.carY, this.player.z);
    if (landed) {
      this.bounce = 0.4;
      this.audio.play("crash");
      this.stunts.burst(this.player.x, this.carY + 1, this.player.z, 90);
      this.auto = null;
      this.save.jumps++;
      this.gainXp(6);
      if (landed === "street") this.toast("Мягкая посадка на асфальт", "good");
      else this.toast(`${landed.name}. Собирайте звёзды!`, "good");
      this.resetRoute();
    }
    this.visual(dt, 0, 0, true);
  }

  /** задание начинается на улице: спускаем машину с крыши */
  private leaveRoof() {
    if (!this.rooftops.roof && !this.rooftops.flight) return;
    this.rooftops.reset();
    Object.assign(this.player, { x: ROOF_SPOT.x, z: ROOF_SPOT.z, h: Math.PI / 2, vx: 0, vz: 0, speed: 0 });
  }

  navChallenge(id: string) {
    const c = CHALLENGES.find((q) => q.id === id)!;
    const off = this.navPoint?.name === c.title;
    const pr = project({ x: c.at[0], z: c.at[1] });
    this.navPoint = off ? null : { edge: pr.edge, s: pr.s, side: 1, x: c.at[0], z: c.at[1], name: c.title };
    this.navStation = this.navGarage = this.navRoof = false;
    this.resetRoute();
    this.emit();
  }

  toggleRoofNav() {
    this.navPoint = null;
    this.navRoof = !this.navRoof;
    this.navStation = this.navGarage = false;
    this.resetRoute();
    this.emit();
  }

  private visual(dt: number, yaw: number, braking: number, gas: boolean) {
    const pl = this.player;
    const vf = pl.speed;
    const fx = Math.sin(pl.h);
    const fz = Math.cos(pl.h);
    this.bounce = Math.max(0, this.bounce - dt);
    const y = this.carY + Math.abs(Math.sin(this.bounce * 20)) * this.bounce * 0.5 + (this.special?.hover ?? 0);
    let slope = Math.atan2(height(pl.x + fx * 1.6, pl.z + fz * 1.6) - height(pl.x - fx * 1.6, pl.z - fz * 1.6), 3.2);
    if (this.rooftops.flight) slope = this.rooftops.slope;
    else if (this.rooftops.roof) slope = this.rooftops.slope;
    else if (this.air) slope = Math.atan(this.air.vy / 22);
    else if (this.lift > 0 && this.onRamp) slope = Math.atan2(RAMP_H, RAMP_LEN) * Math.sign(fx * this.onRamp.dx + fz * this.onRamp.dz);
    this.car.group.position.set(pl.x, y + 0.02, pl.z);
    this.car.group.rotation.set(-slope, pl.h, 0, "YXZ");
    const roll = THREE.MathUtils.clamp(-yaw * vf * 0.006, -0.09, 0.09);
    const pitch = THREE.MathUtils.clamp(braking * 0.004 * Math.sign(vf) - (gas ? this.pedal.gas * 0.025 : 0), -0.06, 0.07);
    this.car.body.rotation.z += (roll - this.car.body.rotation.z) * Math.min(1, dt * 8);
    this.car.body.rotation.x += (pitch - this.car.body.rotation.x) * Math.min(1, dt * 8);
    for (const w of this.car.wheels) w.rotation.x += (vf * dt) / 0.33;
    for (const f of this.car.front) f.rotation.y = this.pedal.steer * 0.45;
    this.tailMat.color.set(braking > 0 ? 0xff2222 : this.env.night > 0.5 ? 0xaa1a1a : 0x661111);
    this.audio.update(vf, this.pedal.gas, this.weather === "storm" ? 1.5 : this.weather === "rain" ? 1 : 0);
  }

  private impact(speed: number, what: "car" | "wall") {
    if (speed < 2 || this.cooldown[what]) return;
    this.cooldown[what] = what === "car" ? 2.5 : 3.5;
    const wear = (speed - 1.5) * (what === "car" ? 0.16 : 0.07) * [1, 0.75, 0.55, 0.35][this.save.business.service] * this.armor;
    this.driftScore = 0;
    if (what === "car") this.offence(18);
    if (this.mission?.def.fragile && speed > 3 && this.quest?.guarded) {
      this.quest.consumeShield();
      this.toast("Чехол выдержал удар", "good");
    } else if (this.mission?.def.fragile && speed > 3) {
      if (++this.mission.hits >= this.mission.def.fragile) this.failMission("слишком сильно трясли");
      else this.toast(`Криптонит шевелится! Ударов: ${this.mission.hits} из ${this.mission.def.fragile}`, "bad");
    }
    this.save.health = Math.max(0, this.save.health - wear);
    this.audio.play("crash");
    if (what === "car") {
      this.penalize("car", "Столкновение", speed > 10 ? 0.8 : 0.4);
      this.chat.react("crash");
    } else if (speed > 4) {
      this.penalize("wall", "Удар о препятствие", 0.2, 0.6);
      this.chat.react("bump");
    }
  }

  private resolve(nx: number, nz: number, push: number, what: "wall" | null) {
    const pl = this.player;
    pl.x += nx * push;
    pl.z += nz * push;
    const vn = pl.vx * nx + pl.vz * nz;
    if (vn < 0) {
      if (what) this.impact(-vn, what);
      pl.vx = (pl.vx - nx * vn * 1.2) * 0.98;
      pl.vz = (pl.vz - nz * vn * 1.2) * 0.98;
    }
  }

  private collide() {
    const pl = this.player;
    const R = 1.05;
    for (const off of [1.25, -1.25]) {
      const cx = pl.x + Math.sin(pl.h) * off;
      const cz = pl.z + Math.cos(pl.h) * off;
      const hit = this.city.world.hit(cx, cz, R);
      if (hit) this.resolve(hit.nx, hit.nz, hit.push, "wall");
      const tram = this.transit.hit(cx, cz, R);
      if (tram) {
        if (Math.abs(pl.speed) > 1.5) this.impact(Math.abs(pl.speed), "car");
        this.resolve(tram.nx, tram.nz, tram.push, null);
      }
      if (Math.abs(pl.speed) > 3 && this.transit.bump(cx, cz)) {
        this.audio.play("crash");
        this.penalize("courier", "Задели курьера", 0.7);
      }
      for (const c of this.traffic.hidden ? [] : this.traffic.cars) {
        if (Math.abs(c.x - pl.x) > 8 || Math.abs(c.z - pl.z) > 8) continue;
        for (const co of c.offs) {
          const ox = c.x + Math.sin(c.heading) * co;
          const oz = c.z + Math.cos(c.heading) * co;
          const d = Math.hypot(cx - ox, cz - oz);
          if (d < R * 2 && d > 0.01) {
            if (Math.abs(pl.speed) < 0.8) {
              c.path.d = Math.max(0, c.path.d - Math.max(0, c.speed) * 0.05);
              c.speed = 0;
              c.stun = 0.5;
              if (!c.pass && (c.stuck ?? 0) < 3.4) c.stuck = 3.4;
              continue;
            }
            const ux = (cx - ox) / d;
            const uz = (cz - oz) / d;
            const rel = -((pl.vx - Math.sin(c.heading) * c.speed) * ux + (pl.vz - Math.cos(c.heading) * c.speed) * uz);
            // удар в стоящего игрока — не его вина
            if (Math.abs(pl.speed) > 1.5) this.impact(rel, "car");
            if (rel > 1.5) c.stun = 1.5;
            this.resolve(ux, uz, R * 2 - d, null);
          }
        }
      }
    }
    if (this.traffic.trainHits(pl.x, pl.z)) {
      const side = pl.x < RAIL_X ? -1 : 1;
      pl.x = RAIL_X + side * 4.2;
      pl.vx = side * 8;
      this.impact(14, "car");
    }
    // пешеходы
    const fx = Math.sin(pl.h);
    const fz = Math.cos(pl.h);
    if (Math.abs(pl.speed) > 3)
      for (const p of this.crowd.people) {
        const dx = p.x - pl.x;
        const dz = p.z - pl.z;
        if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || p.scare > 0 || p.asleep || p === this.passenger) continue;
        if (Math.abs(dx * fx + dz * fz) < 2.4 && Math.abs(dx * fz - dz * fx) < 1.2) {
          p.scare = 2.4;
          p.wait = 2.4;
          p.x += (dx * fz - dz * fx > 0 ? fz : -fz) * 1.2;
          p.z += (dx * fz - dz * fx > 0 ? -fx : fx) * 1.2;
          this.audio.play("crash");
          this.penalize("ped", "Задели пешехода", 1);
          this.offence(55);
          this.chat.react("ped");
          pl.vx *= 0.2;
          pl.vz *= 0.2;
        }
      }
  }

  private judge(dt: number, px: number, pz: number, vf: number, prevVf: number, braking: number, yaw: number, hand: boolean, offroad: boolean) {
    const pl = this.player;
    const v = Math.abs(vf);
    if (this.special || this.races.active) return;
    const soft = 1 + this.carDef.comfort * 0.5 + this.save.upgrades.suspension * 0.12 + (this.save.upgrades.interior >= 3 ? 0.1 : 0);
    const speedCare = this.ride ? PAX[this.ride.order.type].speed : 1;

    if (v > 23 && !this.onHighway) this.offence(dt * 9);
    if (v * 3.6 > this.speedLimit + 9 && speedCare > 0.5 && !this.onHighway) {
      this.timers.speed += dt;
      if (this.timers.speed > 4) {
        this.timers.speed = 0;
        this.penalize("speed", "Превышение скорости", 0.1 * Math.min(1.5, speedCare), 0.5);
        this.chat.react("speed");
      }
    } else this.timers.speed = Math.max(0, this.timers.speed - dt);

    const drifting = this.driftK > 0.15;
    const harshBrake = !drifting && (hand ? v > 9 : braking > 12.2 * soft && v > 11) && vf < prevVf;
    const harshTurn = !drifting && Math.abs(vf * yaw) > 17 * soft;
    if ((harshBrake || harshTurn) && !this.cooldown.harsh && this.ride?.phase === "riding") {
      this.cooldown.harsh = 7;
      this.penalize("harsh", "Резкий манёвр", 0.1 * this.comfortFactor(), 0.5);
      this.chat.react(harshBrake ? "brake" : "turn");
    }

    const pr = project(pl);
    const e = EDGES[pr.edge];
    let wrongSide = false;
    if (e.kind === "street" && pr.dist < ROAD_HALF && pr.s > 10 && pr.s < e.len - 10 && v > 5) {
      const dir = vf >= 0 === Math.sin(pl.h) * pr.dx + Math.cos(pl.h) * pr.dz >= 0 ? 1 : -1;
      const p = pointOn(e, pr.s);
      wrongSide = (pl.x - p.x) * -pr.dz * dir + (pl.z - p.z) * pr.dx * dir < -1;
    }
    this.timers.oncoming = wrongSide ? this.timers.oncoming + dt : 0;
    if (this.timers.oncoming > 2.5) {
      this.timers.oncoming = -3;
      this.penalize("oncoming", "Встречная полоса", 0.2, 0.6);
      this.offence(14);
      this.chat.react("oncoming");
    }

    this.timers.offroad = offroad && v > 4 ? this.timers.offroad + dt : Math.min(0, this.timers.offroad + dt);
    if (this.timers.offroad > 2) {
      this.timers.offroad = -5;
      this.penalize("offroad", "Езда вне дороги", 0.15, 0.45);
      this.chat.react("offroad");
    }

    // проезд на красный: пересечение стоп-линии при красном сигнале
    const fx = Math.sin(pl.h);
    const fz = Math.cos(pl.h);
    const dx = pl.x - px;
    const dz = pl.z - pz;
    const alongX = Math.abs(dx) > Math.abs(dz);
    const d = alongX ? { x: Math.sign(dx), z: 0 } : { x: 0, z: Math.sign(dz) };
    if (vf < 2) return;
    for (const n of NODES) {
      if (!n.signal || Math.abs(n.x - pl.x) > 16 || Math.abs(n.z - pl.z) > 16) continue;
      const now = (pl.x + fx * 1.6 - n.x) * d.x + (pl.z + fz * 1.6 - n.z) * d.z;
      const before = (px + fx * 1.6 - n.x) * d.x + (pz + fz * 1.6 - n.z) * d.z;
      const lat = (pl.x - n.x) * -d.z + (pl.z - n.z) * d.x;
      if (before < -8 && now >= -8 && Math.abs(lat) < ROAD_HALF) {
        const l = lightState(this.time, n.id, alongX);
        if (l.s === "r" && l.since > 0.6 && !this.cooldown.red) {
          this.cooldown.red = 4;
          this.penalize("red", "Проезд на красный", 0.4);
          this.offence(40);
          this.chat.react("red");
        }
      }
    }
  }

  /** разрешённая скорость там, где сейчас машина */
  get speedLimit() {
    const pr = project(this.player);
    const kind = EDGES[pr.edge].kind;
    if (kind === "yard") return 30;
    if (kind === "park") return 40;
    if (kind === "road") return 110;
    return this.weather === "rain" || this.weather === "storm" || this.weather === "snow" || this.weather === "fog" ? 50 : 60;
  }

  // ---------- Уровни, школа, спецзадания ----------
  gainXp(amount: number) {
    for (const level of addXp(this.save, amount, this.rating)) {
      this.audio.play("level");
      const extra = UNLOCKS[level] ? ` · открыто: ${UNLOCKS[level]}` : "";
      this.toast(`Уровень ${level}! Пассивный доход ${levelIncome(level)} ₽/ч${extra}`, "good");
      this.save.money += level * 100;
    }
  }

  private takeControl() {
    if (this.control === "turns") {
      this.savedControl = "turns";
      this.control = "full";
      this.auto = null;
      this.turnPrompt = null;
    }
  }

  private giveControl() {
    if (!this.savedControl) return;
    this.control = this.savedControl;
    this.savedControl = null;
    this.auto = null;
  }

  private beginSchool() {
    this.takeControl();
    this.orders = [];
    this.school = new School(this);
    this.school.lesson.start?.(this.school);
    this.toast("Добро пожаловать в автошколу!", "info");
    this.voice.say("Добро пожаловать в автошколу! Сначала сдадим экзамен, потом на линию.", "man");
  }

  schoolOrder() {
    const o = makeOrder({ from: this.player, heading: this.player.h, hour: 12, weather: "clear", car: this.carDef, rating: 5, now: this.time });
    this.orders = [{ ...o, name: "Инструктор Палыч", type: "normal", expires: Infinity, eta: o.eta + 60 }];
    this.phoneTab = "orders";
    this.audio.play("order");
    this.emit();
  }

  finishSchool() {
    this.school = null;
    this.save.school = true;
    this.giveControl();
    this.gainXp(40);
    this.callT = 100;
    this.orderT = 4;
    this.persist();
    this.showDialog({
      icon: "",
      title: "Права получены!",
      lines: [
        { from: "them", text: "Поздравляю, экзамен сдан. Теперь ты таксист. Следи за рейтингом: без него высокие уровни не дадут." },
        { from: "them", text: "Гараж — на площади, челленджи — у светящихся столбов. А странные вызовы приходят сами." },
      ],
      options: [{ label: "На линию!", pick: () => this.showDialog(null) }],
    });
  }

  private tellAbout() {
    const story = this.save.story;
    if (story) {
      const mission = story.startsWith("m:") ? MISSIONS.find((m) => m.id === story.slice(2)) : null;
      const lines = mission
        ? [`Представляете, кто сидел на вашем месте? ${mission.client}!`, `Дело называлось «${mission.title}». Я еле руль удержал.`, "И ведь справились. До сих пор не верится."]
        : STORIES[story as SpecialId];
      if (lines) this.chat.tellStory(lines);
      this.save.story = null;
    } else if (this.save.fame > 0 && Math.random() < 0.35) this.chat.fan();
  }

  /** случайный спецвызов: ничего не запланировано заранее */
  private randomCall() {
    const s = this.save;
    const pickOf = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
    const crazy: SpecialId[] = ["ghosts", "aliens", "dino"];
    if (s.fame > 0) crazy.push("hero");
    let special: SpecialId | null = null;
    if (s.level >= 5 && s.fame === 0 && Math.random() < 0.85) special = "hero";
    else if (Math.random() < 0.65) {
      const fresh = crazy.filter((id) => !s.missionsDone.includes(id));
      special = pickOf(fresh.length ? fresh : crazy);
    }
    if (special) return this.offerSpecial(special);
    const fresh = MISSIONS.filter((m) => !s.missionsDone.includes(m.id) && m.id !== "ghost");
    const m = pickOf(fresh.length ? fresh : MISSIONS);
    this.offer(m.id, m.icon, m.title, m.client, m.brief, m.reward, () => this.startMission(m.id));
  }

  offerSpecial(id: SpecialId) {
    const d = SPECIALS[id];
    this.offer(id, d.icon, d.title, d.client, d.call[0], d.reward, () => this.beginSpecial(id));
  }

  /** персонаж появляется над чатом и объясняет задачу; отвечаем прямо в чате */
  private offer(id: string, icon: string, title: string, client: string, text: string, reward: number, accept: () => void) {
    this.audio.play("siren");
    this.caller = { id, name: client, icon, title };
    this.callLeft = 45;
    this.chat.clear();
    const options = callOptions(
      STORIES_X[id],
      () => {
        this.callLeft = 0;
        this.farewellT = 8;
        addKarma(this.save, 3);
        accept();
      },
      () => {
        this.callLeft = 0;
        this.farewellT = 6;
        addKarma(this.save, -3);
      },
    );
    this.chat.narrate(client, text, 0.2, options);
    this.toast(`Спецвызов: ${title} · ${reward} ₽`, "info");
  }

  private startStory(id: string, name: string, icon: string, title: string) {
    this.caller = { id, name, icon, title };
    this.callLeft = 0;
    this.quest?.dispose();
    this.quest = new QuestStory(this, id, name);
  }

  private endStory() {
    this.quest?.dispose();
    this.quest = null;
    this.farewellT = 12;
  }

  private dismissCaller() {
    this.caller = null;
    this.callLeft = 0;
    this.chat.clear();
  }

  addQuestTime(sec: number) {
    this.special?.addTime(sec);
    if (this.mission && this.mission.left !== null) this.mission.left = Math.max(5, this.mission.left + sec);
  }

  shakeChase() {
    this.pursuit.clear();
  }

  private updateStory(dt: number) {
    if (this.quest) {
      this.quest.update(dt, this.special ? this.special.stage : (this.mission?.i ?? 0) + 1);
      return;
    }
    if (!this.caller) return;
    // чат занял кто-то другой — персонаж уходит
    if (this.chat.name && this.chat.name !== this.caller.name) {
      this.caller = null;
      this.callLeft = 0;
    } else if (this.callLeft > 0) {
      if ((this.callLeft -= dt) <= 0) {
        this.chat.options = [];
        this.chat.narrate(this.caller.name, "Не отвечаете… Перезвоню позже.", 0.2);
        this.farewellT = 5;
      }
    } else if ((this.farewellT -= dt) <= 0) this.dismissCaller();
  }

  private beginSpecial(id: SpecialId) {
    if (this.special || this.ride || this.mission || this.school || this.briefing) return;
    const venue = SPECIAL_VENUE[id];
    if (!venue) return this.launchSpecial(id);
    this.challenges.cancel();
    this.stopChase();
    this.leaveRoof();
    this.orders = [];
    this.result = null;
    this.navPoint = null;
    this.navRoof = this.navStation = this.navGarage = false;
    this.phoneTab = "quests";
    this.briefing = { venue, title: SPECIALS[id].title, lines: INTRO[id], done: () => this.launchSpecial(id) };
    this.resetRoute();
    this.toast(`Заезжайте: ${VENUES[venue].name}`, "info");
  }

  cancelBriefing() {
    if (!this.briefing) return;
    this.briefing = null;
    this.dismissCaller();
    this.resetRoute();
    this.toast("Встреча отменена", "info");
  }

  private launchSpecial(id: SpecialId) {
    if (this.special || this.ride || this.mission) return;
    this.challenges.cancel();
    this.stopChase();
    this.takeControl();
    this.orders = [];
    this.result = null;
    this.navStation = this.navGarage = false;
    if (this.chat.name !== SPECIALS[id].client) this.chat.clear();
    this.chat.options = [];
    this.air = null;
    this.leaveRoof();
    this.phoneTab = "quests";
    this.navPoint = null;
    this.navRoof = false;
    const d = SPECIALS[id];
    this.startStory(id, d.client, d.icon, d.title);
    this.special = new Special(this, id);
  }

  cancelSpecial() {
    if (this.briefing) return this.cancelBriefing();
    this.special?.fail("вы отказались");
  }

  finishSpecial(win: boolean) {
    const sp = this.special;
    if (!sp) return;
    const d = sp.def;
    // кадр для новостей снимаем, пока великан и прочее ещё на месте
    const frame = win ? this.snapshot() : "";
    sp.dispose();
    this.special = null;
    const extra = this.quest?.finish(win) ?? 0;
    this.endStory();
    this.giveControl();
    // вернуть машину на дорогу после прохода сквозь стены
    const pr = project(this.player);
    if (pr.dist > 4) {
      const p = pointOn(EDGES[pr.edge], pr.s);
      Object.assign(this.player, { x: p.x, z: p.z, vx: 0, vz: 0, speed: 0 });
    }
    this.orderT = 6;
    this.callT = 150 + Math.random() * 120;
    this.resetRoute();
    if (!win) {
      this.audio.play("bad");
      this.chat.narrate(d.client, "Эх… Ничего, мы ещё перезвоним.");
      return this.persist();
    }
    const first = !this.save.missionsDone.includes(d.id);
    const sum = Math.round(d.reward * (first ? 1 : 0.6)) + extra;
    this.save.money += sum;
    if (first) this.save.missionsDone = [...this.save.missionsDone, d.id];
    this.save.story = d.id;
    this.gainXp(first ? d.xp : Math.round(d.xp / 2));
    this.toast(`${d.title} выполнено! +${sum} ₽`, "good");
    if (first) this.announceRewards(d.id);
    if (d.id === "ghosts" && !this.save.owned.includes("ecto")) {
      this.save.owned.push("ecto");
      this.toast("В гараже ждёт Экто-кэб!", "good");
    }
    const news: Record<SpecialId, [string, string]> = {
      ghosts: ["ТАКСИСТ ПРОТИВ ВЕЛИКАНА", "Белый великан повержен! Очевидцы утверждают, что жёлтое такси проезжало прямо сквозь дома."],
      aliens: ["ТАРЕЛКА РУХНУЛА НАД ГОРОДОМ", "Неизвестный таксист доставил заряд под флагман пришельцев. Мэрия отрицает всё, кроме салюта."],
      dino: ["ДИНОЗАВР В ПРОБКЕ?", "Горожане сообщают о такси, исчезнувшем во вспышке и вернувшемся без антенны."],
      hero: ["ТАКСИСТ-ГЕРОЙ", "Остановил автобус без тормозов, вытащил человека из огня и домчал до больницы. Весь город говорит о водителе такси!"],
    };
    if (d.id === "hero") {
      this.save.fame++;
      this.save.ratings = [...this.save.ratings, 5, 5, 5].slice(-50);
    }
    this.showNews(...news[d.id], frame);
    if (d.id === "hero") {
      // после выпуска новостей героя ждут на интервью
      this.briefing = {
        venue: "studio",
        title: "Интервью на «Канале 5»",
        lines: INTRO.hero,
        done: () => {
          this.save.money += 1500;
          this.audio.play("cash");
          this.toast("Приз телеканала: +1500 ₽", "good");
          this.persist();
        },
      };
    }
    this.persist();
  }

  private snapshot() {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/jpeg", 0.8);
  }

  private showNews(headline: string, text: string, shot = this.snapshot()) {
    this.news = { headline, text, shot };
    this.keys.clear();
    this.pedal = { gas: 0, brake: 0, steer: 0 };
    this.audio.play("news");
    this.voice.stop();
    this.voice.say("Срочные новости. " + text, "anchor");
    this.emit();
  }

  closeNews() {
    this.news = null;
    this.voice.stop();
    this.emit();
  }

  endChallenge() {
    this.giveControl();
    this.orderT = 4;
    this.resetRoute();
    this.persist();
  }

  acceptChallenge() {
    if (this.races.active) return;
    if (!this.challenges.near || this.ride || this.mission || this.special || this.school) return;
    this.takeControl();
    this.stopChase();
    this.orders = [];
    this.navStation = this.navGarage = false;
    this.phoneTab = "quests";
    this.navPoint = null;
    this.navRoof = false;
    this.challenges.accept();
    this.emit();
  }

  private dropActivities() {
    this.quest?.dispose();
    this.quest = null;
    if (this.caller) this.dismissCaller();
    this.special?.dispose();
    this.special = null;
    if (this.challenges?.active) this.challenges.cancel();
    this.school = null;
    this.giveControl();
    this.news = null;
    this.garageOpen = false;
    this.navGarage = false;
    this.callT = 90;
  }

  // ---------- Режим «только повороты» ----------
  private laneEnd(leg: Leg, fromS: number) {
    const e = EDGES[leg.edge];
    const end = e.len - trimAt(endNode(leg));
    return lanePoints(leg, Math.min(fromS, e.len - 1), Math.max(end, Math.min(fromS, e.len - 1) + 0.1));
  }

  private junction(a: Auto) {
    const n = NODES[endNode(a.leg)];
    const tIn = legTangent(a.leg, false);
    a.options = {};
    a.single = null;
    a.chosen = null;
    const cands: { leg: Leg; ang: number }[] = n.edges
      .filter((id) => id !== a.leg.edge)
      .map((id) => {
        const leg: Leg = { edge: id, dir: EDGES[id].a === n.id ? 1 : -1 };
        return { leg, ang: turnAngle(tIn, legTangent(leg, true)) };
      });
    if (!cands.length) a.single = { edge: a.leg.edge, dir: -a.leg.dir as 1 | -1 };
    else if (cands.length === 1) a.single = cands[0].leg;
    else {
      const best: Partial<Record<TurnKind, number>> = {};
      for (const c of cands) {
        const kind: TurnKind = Math.abs(c.ang) < 0.6 ? "straight" : c.ang > 0 ? "right" : "left";
        const off = Math.abs(Math.abs(c.ang) - (kind === "straight" ? 0 : Math.PI / 2));
        if (best[kind] === undefined || off < best[kind]!) {
          best[kind] = off;
          a.options[kind] = c.leg;
        }
      }
      // две дороги в одну сторону: раздаём по порядку углов, чтобы ни одна не пропала
      if (Object.keys(a.options).length < Math.min(3, cands.length)) {
        const sorted = [...cands].sort((p, q) => p.ang - q.ang);
        const kinds: TurnKind[] = ["left", "straight", "right"];
        const first = sorted.length > 2 || sorted[0].ang < -0.6 ? 0 : sorted[1].ang > 0.6 ? 0 : Math.abs(sorted[0].ang) > Math.abs(sorted[1].ang) ? 0 : 1;
        a.options = {};
        sorted.slice(0, 3).forEach((c, i) => (a.options[kinds[first + i]] = c.leg));
      }
    }
  }

  private startAuto(): Auto {
    const pl = this.player;
    let { edge, s, dir } = headingDir(pl, pl.h);
    // стоя на месте, разворачиваемся к цели
    const t = this.target;
    if (t && Math.abs(pl.speed) < 1) dir = findRoute(pl, pl.h, t).legs[0].dir;
    const leg: Leg = { edge, dir };
    const e = EDGES[edge];
    const s0 = dir > 0 ? s : e.len - s;
    const ahead = Math.min(s0 + 9, e.len - 1);
    const lane = this.laneEnd(leg, ahead);
    const path = new Path([{ x: pl.x, z: pl.z }, ...lane]);
    const a: Auto = { leg, path, connectorLen: path.lens[1], s0: ahead, options: {}, single: null, chosen: null, blocked: 0, ghost: 0, waiting: false };
    this.junction(a);
    return a;
  }

  /** где машина на текущем участке (по ходу движения) */
  private autoS(a: Auto) {
    return a.path.d < a.connectorLen ? a.s0 - (a.connectorLen - a.path.d) : a.s0 + (a.path.d - a.connectorLen);
  }

  private autoFrom(a: Auto) {
    const e = EDGES[a.leg.edge];
    const s = Math.max(0.5, Math.min(e.len - 0.5, a.leg.dir > 0 ? this.autoS(a) : e.len - this.autoS(a)));
    const p = pointOn(e, s);
    return { p: { x: p.x, z: p.z }, h: Math.atan2(p.dx * a.leg.dir, p.dz * a.leg.dir) };
  }

  private autopilot(dt: number) {
    const pl = this.player;
    const a = (this.auto ??= this.startAuto());
    const t = this.target;
    const riding = this.ride?.phase;
    let want = t && riding !== "boarding" && riding !== "leaving" && this.save.fuel > 0 ? (this.boosting ? 21 : this.onHighway ? 18 : 13.5) : 0;
    const left = a.path.len - a.path.d;
    const nodeId = endNode(a.leg);
    const stopAt = (d: number, dec = 6) => (want = Math.min(want, d <= 0.3 ? 0 : Math.sqrt(2 * dec * d)));
    if (a.path.d < a.connectorLen) want = Math.min(want, 8);

    want = Math.min(want, this.incidents.limit(pl.x, pl.z, pl.h));

    // цель на текущем участке
    let arriving = false;
    if (t && t.edge === a.leg.edge) {
      const e = EDGES[a.leg.edge];
      const goal = a.leg.dir > 0 ? t.s : e.len - t.s;
      const d = goal - this.autoS(a);
      if (d > -5) {
        stopAt(Math.max(0, d - 0.3), 5);
        arriving = true;
      }
    }

    const chosen = a.single ?? (a.chosen ? a.options[a.chosen]! : a.options.straight);
    a.waiting = false;
    if (!arriving) {
      const next = chosen;
      if (!next) {
        stopAt(left - 0.3);
        a.waiting = left < 4;
      } else if (Math.abs(turnAngle(legTangent(a.leg, false), legTangent(next, true))) > 0.6 && left < 16) want = Math.min(want, 7 + left * 0.3);
      if (NODES[nodeId].signal) {
        const l = lightState(this.time, nodeId, Math.abs(legTangent(a.leg, false).x) > 0.5);
        if (l.s !== "g" && left > 1 && !(l.s === "y" && left < 7)) stopAt(left - 1.6);
      }
    }

    // с автоприёмом не стоим вечно на Т-образном перекрёстке: через 4 с сворачиваем по маршруту
    this.turnWait = a.waiting && this.save.autoAccept ? this.turnWait + dt : 0;
    if (this.turnWait > 4) {
      const next = this.route?.legs[1]?.edge;
      const kinds = Object.keys(a.options) as TurnKind[];
      a.chosen = kinds.find((k) => a.options[k]!.edge === next) ?? kinds[0] ?? null;
      this.turnWait = 0;
    }

    // препятствия впереди
    a.ghost = Math.max(0, a.ghost - dt);
    const fx = Math.sin(pl.h);
    const fz = Math.cos(pl.h);
    let blocked = false;
    const check = (o: { x: number; z: number }, reach: number) => {
      const dx = o.x - pl.x;
      const dz = o.z - pl.z;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) return;
      const ahead = dx * fx + dz * fz;
      if (ahead > 0.5 && ahead < reach && Math.abs(dx * fz - dz * fx) < 1.9) {
        want = Math.min(want, ahead < 6.8 ? 0 : (ahead - 6.8) * 1.6);
        blocked = true;
      }
    };
    if (!a.ghost) {
      for (const c of this.traffic.cars) check(c, 15);
      for (const p of this.peopleOnRoad()) check(p, 12);
    }
    // коров и собак объезжать нечем — ждём всегда
    for (const x of this.incidents.blockers()) check(x, 13);
    for (const x of this.wonders.blockers()) check(x, 13);
    const cross = this.traffic.crossingAhead(pl.x, pl.z, pl.h);
    if (cross < 22) stopAt(cross);
    a.blocked = blocked && Math.abs(pl.speed) < 0.5 ? a.blocked + dt : 0;
    if (a.blocked > 6) {
      a.ghost = 2.5;
      a.blocked = 0;
    }

    pl.speed += Math.max(-11 * dt, Math.min((this.boosting ? 11 : 5) * dt, want - pl.speed));
    if (pl.speed < 0.3 && want === 0) pl.speed = 0;
    const move = Math.max(0, pl.speed) * dt;
    a.path.d += move;
    if (pl.speed > 0.8 && !this.races.active) this.save.fuel = Math.max(0, this.save.fuel - move * this.carDef.fuel * (1 - this.save.upgrades.tank * 0.18));

    if (a.path.d >= a.path.len - 0.4 && chosen && !arriving) {
      // перекрёсток пройден: выезжаем на следующий участок
      const rec = this.route?.legs[1];
      if (a.chosen && rec && rec.edge === chosen.edge && this.ride) this.ride.goodTurns++;
      const lane = this.laneEnd(chosen, Math.min(EDGES[chosen.edge].len / 2, trimAt(endNode(a.leg))));
      const from = a.path.at(a.path.len);
      const bend = connector(from, legTangent(a.leg, false), lane[0], legTangent(chosen, true));
      a.path = new Path([from, ...bend, ...lane]);
      a.connectorLen = a.path.lens[bend.length + 1];
      a.s0 = Math.min(EDGES[chosen.edge].len / 2, trimAt(endNode(a.leg)));
      a.leg = chosen;
      this.junction(a);
      this.routeT = 0;
    } else a.path.d = Math.min(a.path.d, a.path.len);

    const p = a.path.at(a.path.d);
    const diff = Math.atan2(Math.sin(p.h - pl.h), Math.cos(p.h - pl.h));
    const yaw = move > 0 ? diff * Math.min(1, dt * 10) : 0;
    pl.h += yaw;
    pl.x = p.x;
    pl.z = p.z;
    pl.vx = Math.sin(pl.h) * pl.speed;
    pl.vz = Math.cos(pl.h) * pl.speed;
    this.pedal.steer = THREE.MathUtils.clamp(diff * 2, -1, 1);
    this.pedal.gas = want > pl.speed ? 0.4 : 0;
    this.visual(dt, yaw / Math.max(dt, 0.001), want < pl.speed - 0.5 ? 3 : 0, false);

    // подсказка поворота
    const kinds = (["left", "straight", "right"] as TurnKind[]).filter((k) => a.options[k]);
    const dist = a.path.len - a.path.d;
    if (t && !arriving && !a.single && kinds.length && dist < 55) {
      const rec = this.route?.legs[1];
      const recommended = kinds.find((k) => a.options[k]!.edge === rec?.edge) ?? null;
      this.turnPrompt = { options: kinds, recommended, chosen: a.chosen, dist, waiting: a.waiting };
    } else this.turnPrompt = null;
  }

  // ---------- Гонки ----------
  prepareRace() {
    this.transit.setCleared(true);
    this.wonders.clear();
    if (this.caller) this.dismissCaller();
    this.orders = [];
    this.result = null;
    this.chat.clear();
    this.voice.stop();
    this.stopChase();
    this.heat = 0;
    this.navPoint = null;
    this.navStation = this.navGarage = this.navRoof = false;
    this.phoneMin = true;
    this.takeControl();
    this.air = null;
    this.nitro = this.nitroCap;
    this.resetRoute();
  }

  restoreAfterRace() {
    this.transit.setCleared(false);
    this.giveControl();
    this.phoneMin = false;
    this.orderT = 6;
    this.resetRoute();
  }

  clearWanted() {
    this.stopChase();
    this.heat = 0;
  }

  refreshCar() {
    this.buildPlayerCar();
  }

  raceNav(spot: Spot) {
    const off = this.navPoint?.name === spot.name;
    this.navPoint = off ? null : spot;
    this.navStation = this.navGarage = this.navRoof = false;
    this.resetRoute();
    this.emit();
  }

  /** перемотать к началу ночных заездов, пока водитель свободен */
  waitForNight() {
    if (this.ride || this.mission || this.special || this.school || this.challenges.active || this.races.active) return this.toast("Сначала освободитесь", "bad");
    if (isStreetNight(this.hour)) return;
    const skip = (22 * 60 - this.save.minutes + 1440) % 1440;
    this.save.minutes = 22 * 60;
    this.weatherLeft -= skip;
    this.orders = [];
    this.toast("Вы отдохнули до 22:00. Улицы просыпаются", "info");
    this.persist();
  }

  toggleWorkshop(id: "city" | "field" | null) {
    this.races.workshopOpen = id;
    this.keys.clear();
    this.pedal = { gas: 0, brake: 0, steer: 0 };
    this.emit();
  }

  togglePhone() {
    this.phoneMin = !this.phoneMin;
    this.emit();
  }

  // ---------- Мир ----------
  private peopleOnRoad() {
    return this.crowd.people.filter(
      (p) => p.pose === "cross" && p.path && Math.hypot(p.x - p.path[0].x, p.z - p.path[0].z) > 1.3 && Math.hypot(p.x - p.path[1].x, p.z - p.path[1].z) > 1.3,
    );
  }

  private updateWorld(dt: number) {
    const s = this.save;
    const gameMin = dt * 2;
    s.minutes += gameMin;
    if (s.promo > 0 && (s.promo -= gameMin) <= 0) {
      s.promo = 0;
      this.toast("Рекламная акция закончилась", "info");
    }
    this.weatherLeft -= gameMin;
    if (this.weatherLeft <= 0) {
      this.weather = this.forecast;
      const list = (Object.keys(WEATHER) as WeatherId[]).filter((w) => w !== this.weather);
      let r = Math.random() * list.reduce((a, w) => a + WEATHER[w].weight, 0);
      this.forecast = list.find((w) => (r -= WEATHER[w].weight) <= 0) ?? "clear";
      this.weatherLeft = 90 + Math.random() * 130;
    }
    if (this.weather !== this.lastWeather) {
      this.lastWeather = this.weather;
      const w = WEATHER[this.weather];
      this.toast(`${w.label}. Тариф ×${w.price}`, "info");
      if (this.ride?.phase === "riding" && this.weather !== "cloudy") this.chat.react(this.weather);
    }
    const fleet = s.drivers.reduce((a, d) => a + driverIncome(d) * timeInfo(this.hour).mult * WEATHER[this.weather].price, 0);
    const income = fleet + this.passiveIncome;
    this.accum.income += (income * gameMin) / 60;
    this.accum.incomeMin += gameMin;
    if (this.accum.incomeMin >= 60) {
      const got = Math.round(this.accum.income);
      if (got > 0) {
        const total = s.drivers.reduce((a, d) => a + driverIncome(d), 0);
        const share = fleet / (fleet + this.passiveIncome || 1);
        s.drivers.forEach((d) => (d.earned += Math.round((got * share * driverIncome(d)) / total)));
        s.money += got;
        this.toast(`Бизнес заработал +${got} ₽`, "good");
      }
      this.accum.income = 0;
      this.accum.incomeMin = 0;
    }
    if (s.minutes >= 1440) {
      s.minutes -= 1440;
      const cost = LICENSE_DAILY + s.drivers.length * DRIVER_DAILY;
      s.money -= cost;
      s.day++;
      this.toast(`День ${s.day}. Расходы за сутки: −${cost} ₽`, "info");
    }
  }

  /** Реплики пассажира про то, что видно за окном */
  private observe() {
    const r = this.ride;
    const pl = this.player;
    if (!r || r.phase !== "riding") return;
    const ev = this.life.nearest(pl.x, pl.z, 32);
    if (ev && !this.seenEvents.has(ev.id)) {
      this.seenEvents.add(ev.id);
      this.chat.react(ev.type);
    }
    const i = X.findIndex((_, k) => pl.x >= X[k] && pl.x < X[k + 1]);
    const j = Z.findIndex((_, k) => pl.z >= Z[k] && pl.z < Z[k + 1]);
    if (i >= 0 && j >= 0 && zoneOf(i, j) === "park" && Math.abs(pl.x + 4) < 45 && Math.abs(pl.z - 118) < 50) this.chat.react("park");
    if ((pl.z > RIVER.z0 && pl.z < RIVER.z1 && onRiverBridge(pl.x)) || (pl.x > 86 && pl.x < 98 && onCanalBridge(pl.z))) this.chat.react("bridge");
    if (Math.abs(pl.speed) < 1 && this.traffic.crossingAhead(pl.x, pl.z, pl.h) < 14) this.chat.react("train");
    if (this.hour >= 22 || this.hour < 4) this.chat.react("night");
    if (pl.x > 225) this.chat.react("country");
  }

  /** надбавки за стоянку в районе подачи и мастерство машины */
  private withDistrict(o: Order) {
    const area = districtMult(this.save, o.pickup);
    const own = 1 + mastery(this.save, this.save.car).fare;
    if (this.save.vipNext) {
      o.fare *= 3;
      o.breakdown.push({ label: "По связям", value: "×3" });
    }
    if (area > 1) o.breakdown.push({ label: "Ваша стоянка", value: "×" + area.toFixed(2) });
    if (own > 1) o.breakdown.push({ label: "Мастерство", value: "×" + own.toFixed(2) });
    o.fare = Math.round((o.fare * area * own) / 10) * 10;
    return o;
  }

  private updateOrders(dt: number) {
    const before = this.orders.length;
    this.orders = this.orders.filter((o) => o.expires > this.time);
    if (before !== this.orders.length) this.emit();
    if (!this.online || this.ride || this.mission || this.special || this.school || this.challenges.active || this.races.active) return;
    this.orderT -= dt;
    const dispatch = this.save.business.dispatch;
    if (this.orderT <= 0 && this.orders.length < (dispatch >= 2 ? 3 : 2)) {
      this.orders.push(
        this.withDistrict(makeOrder({
          from: this.player, heading: this.player.h, hour: this.hour, weather: this.weather, car: this.carDef, rating: this.rating, now: this.time,
          bonus: (1 + this.save.business.ads * 0.04 + [0, 0.03, 0.06, 0.1][this.save.upgrades.sign]) * (dispatch >= 3 ? 1.05 : 1) * this.rank.bonus
            * (1 + synergyBonus(this.save.business, "fare") + [0, 0, 0.05, 0.1][this.save.business.tower] + (this.save.promo > 0 ? 0.1 : 0)),
          airport: this.save.business.airport,
          demand: (p) => {
            const ev = this.life.nearest(p.x, p.z, 55);
            return ev ? { title: `Спрос: ${ev.title.toLowerCase()}`, mult: 1.15 } : null;
          },
        })),
      );
      this.audio.play("order");
      // изредка два заказа подряд, обычно — долгая и непредсказуемая тишина
      const pause = Math.random() < 0.14 ? 5 + Math.random() * 7 : 18 + Math.random() ** 2.4 * 70;
      this.orderT = pause * (this.rating >= 4 ? 1 : 1.3) * [1, 0.85, 0.72, 0.6][dispatch];
      this.emit();
    }
  }

  private updateAuto(dt: number) {
    if (!this.save.autoAccept || !this.online || this.ride || this.navStation || this.mission || this.caller) return;
    this.autoT += dt;
    if (this.result) {
      // экран итогов закрывается сам
      if (this.autoT > 5) {
        this.closeResult();
        this.autoT = 0;
      }
      return;
    }
    if (this.autoT < 1.5 || !this.orders.length) return;
    if (this.save.fuel < 8) {
      this.autoT = -20;
      this.toast("Мало топлива — автоприём ждёт заправки", "bad");
      return;
    }
    // самый выгодный заказ с учётом подачи
    const value = (o: Order) => o.fare / (o.distance + Math.hypot(o.pickup.x - this.player.x, o.pickup.z - this.player.z) + 60);
    const best = this.orders.reduce((a, b) => (value(b) > value(a) ? b : a));
    this.autoT = 0;
    this.acceptOrder(best.id);
  }

  private updateIncidents(dt: number) {
    const pl = this.player;
    const avoid = [STATION.edge, GARAGE.edge];
    const bad = this.weather === "rain" || this.weather === "storm" || this.weather === "snow" || this.weather === "fog";
    this.incidents.intensity = (timeInfo(this.hour).label === "Час пик" ? 1.7 : 1) * (bad ? 1.35 : 1);
    this.incidents.calm = !!(this.special || this.school || this.challenges.active || this.races.active);
    if (this.mission) avoid.push(this.mission.spot.edge);
    if (this.ride) avoid.push(this.ride.order.pickup.edge, this.ride.order.dropoff.edge);
    this.incidents.update(dt, this.time, pl, avoid, {
      incident: (i) => {
        this.toast(`${i.title} · ${i.where}`, "info");
        this.routeT = 0;
      },
      surprise: (s) => this.onSurprise(s),
      cash: () => {
        const sum = 100 + Math.floor(Math.random() * 6) * 100;
        this.save.money += sum;
        this.audio.play("cash");
        this.toast(`Находка на дороге: +${sum} ₽`, "good");
      },
      hit: (kind) => {
        // без денежных штрафов: страдают только оценка и настроение
        pl.speed *= 0.3;
        pl.vx *= 0.3;
        pl.vz *= 0.3;
        this.audio.play("crash");
        if (kind === "cow") this.penalize("animal", "Задели корову", 0.5, 1);
        else if (kind === "dog") this.penalize("animal", "Напугали собаку", 0.3, 0.6);
        else if (kind === "moose") this.penalize("animal", "Задели лося", 0.5, 1);
        this.chat.react("bump");
      },
    });

    const jam = this.incidents.affecting(pl.x, pl.z, pl.h);
    if (jam && !this.jamSeen.has(jam.id)) {
      this.jamSeen.add(jam.id);
      // задержка не по вине водителя — клиент даёт больше времени
      if (this.ride?.phase === "riding") this.ride.order.eta += 20;
      this.chat.react(jam.type === "crash" ? "crash_seen" : jam.type);
    }
  }

  private onSurprise(s: SurpriseType) {
    const text: Record<SurpriseType, string> = {
      dog: "Собака выбежала на дорогу!",
      ball: "Мяч на дороге!",
      cash: "Впереди на дороге что-то блестит…",
      ambulance: "Скорая по встречной!",
      chase: "Полицейская погоня!",
      tire: "Колесо катится через дорогу!",
      cart: "Сбежавшая тележка!",
      moose: "Лось на дороге!",
      fireworks: "Салют над дорогой!",
    };
    if (s === "fireworks") {
      const pl = this.player;
      for (let i = 0; i < 4; i++) {
        const x = pl.x + Math.sin(pl.h) * (8 + i * 5) + (i % 2 ? 6 : -6);
        const z = pl.z + Math.cos(pl.h) * (8 + i * 5);
        this.stunts.burst(x, height(x, z) + 9 + i, z, 90);
      }
      this.audio.play("pop");
    }
    this.toast(text[s], "info");
    if (s === "ambulance" || s === "chase") this.audio.play("train");
    this.chat.react(s);
  }

  private updateRoute(dt: number) {
    this.routeT -= dt;
    if (this.routeT > 0) return;
    this.routeT = 0.25;
    const t = this.target;
    this.routeArrows.count = 0;
    if (!t) {
      this.route = null;
      this.maneuver = null;
      return;
    }
    const auto = this.control === "turns" ? this.auto : null;
    const from = auto ? this.autoFrom(auto) : { p: this.player, h: this.player.h };
    let route = findRoute(from.p, from.h, t, !!auto);
    // пока далеко, клиент переходит на ту сторону, откуда вы подъезжаете
    if (t !== STATION && route.length > 32 && t.side !== route.arrive) {
      orientSpot(t, route.arrive);
      if (this.passenger && this.ride?.phase === "toPickup") {
        const c = this.curbPoint(t);
        this.passenger.x = c.x;
        this.passenger.z = c.z;
      }
      route = findRoute(from.p, from.h, t, !!auto);
    }
    this.route = route;
    this.maneuver = nextManeuver(route, from.p);
    if (route.length < this.bestDist) this.bestDist = route.length;
    else if (route.length > this.bestDist + 60) {
      this.bestDist = route.length;
      if (this.ride?.phase === "riding") this.chat.react("wrongway");
    }
    if (this.ride?.phase === "riding" && route.length < 45) this.chat.react("near");

    // стрелки на асфальте
    const d = new THREE.Object3D();
    let n = 0;
    let acc = 3;
    for (let i = 1; i < route.points.length && n < 260; i++) {
      const a = route.points[i - 1];
      const b = route.points[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      while (acc < len && n < 260) {
        const x = a.x + ((b.x - a.x) / len) * acc;
        const z = a.z + ((b.z - a.z) / len) * acc;
        if (Math.hypot(x - this.player.x, z - this.player.z) > 3.5) {
          d.position.set(x, height(x, z) + 0.22, z);
          d.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
          d.updateMatrix();
          this.routeArrows.setMatrixAt(n++, d.matrix);
        }
        acc += 4;
      }
      acc -= len;
    }
    this.routeArrows.count = n;
    this.routeArrows.instanceMatrix.needsUpdate = true;
  }

  /** особый клиент пританцовывает, пока ждёт */
  private figures() {
    const f = this.props.getObjectByName("client");
    if (f) f.children.forEach((c, i) => (c.position.y = Math.abs(Math.sin(this.time * 4 + i)) * 0.15));
  }

  private updateRelics(dt: number) {
    if (this.found && (this.found.ttl -= dt) <= 0) this.found = null;
    const hit = this.relics.update(this.time, { x: this.player.x, y: this.carY, z: this.player.z });
    if (!hit) return;
    this.save.relics = [...(this.save.relics ?? []), hit.def.id];
    this.save.money += 350;
    this.gainXp(40);
    this.found = { def: hit.def, ttl: 9 };
    this.stunts.burst(hit.x, hit.y + 2, hit.z, 140);
    this.audio.play("pop");
    this.toast(`Находка ${this.save.relics.length} из ${RELICS.length}: ${hit.def.title}. +350 ₽`, "good");
    this.persist();
    this.emit();
  }

  setTrophy(open: boolean) {
    this.trophyOpen = open;
    this.keys.clear();
    this.emit();
  }

  private checkGarage() {
    const pl = this.player;
    const inside = this.venues.atGate("garage", pl.x, pl.z) && pl.z < GARAGE_PAD.z1;
    const arrived = this.navGarage && Math.abs(pl.speed) < 1 && Math.hypot(pl.x - GARAGE.x, pl.z - GARAGE.z) < 9;
    const at = inside || arrived;
    if (at && !this.atGarage && !this.ride && !this.mission && !this.special && !this.briefing && !this.school && !this.challenges.active) this.openGarage();
    this.atGarage = at;
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000 || 0.016));
    this.last = now;
    // пока открыт магазин, город стоит
    const frozen = !!this.races.workshopOpen || this.shopOpen || this.trophyOpen || !!this.dialog || !!this.news || this.garageOpen;
    const cine = !!this.venues.cine && this.mode === "play" && !frozen;
    const playing = this.mode === "play" && !frozen && !this.venues.cine;
    const sim = this.mode === "paused" || frozen ? 0 : dt;
    this.time += sim;

    if (playing) {
      for (const k in this.cooldown) {
        this.cooldown[k] -= dt;
        if (this.cooldown[k] <= 0) delete this.cooldown[k];
      }
      this.updateNitro(dt);
      if (this.control === "turns" && !this.rooftops.roof && !this.rooftops.flight) {
        this.air = null;
        this.lift = 0;
        this.autopilot(dt);
      } else this.drive(dt);
      this.updateChase(dt);
      this.updateMission(dt);
      if (this.support && (this.supportT -= dt) <= 0) {
        this.support();
        this.support = null;
      }
      if (!this.school && !this.special && !this.briefing && !this.challenges.active && !this.races.active) {
        this.callT -= dt;
        if (this.callT <= 0 && !this.ride && !this.mission && !this.wanted && !this.result && !this.dialog && !this.caller) {
          this.callT = 340 + Math.random() * 320;
          this.randomCall();
        }
      }
      this.special?.update(dt);
      this.updateStory(dt);
      this.challenges.update(dt);
      this.school?.update(dt);
      const wonder = this.wonders.update(dt, this.player, !this.school && !this.special && !this.challenges.active && !this.mission && !this.wanted && !this.races.active, {
        cash: (sum) => {
          this.save.money += sum;
          this.audio.play("cash");
          this.toast(`+${sum} ₽`, "good");
        },
        bump: () => {
          this.player.speed *= 0.3;
          this.player.vx *= 0.3;
          this.player.vz *= 0.3;
          this.audio.play("crash");
          this.penalize("wonder", "Не пропустили шествие", 0.3, 0.6);
        },
        boom: (x, z) => {
          this.stunts.burst(x, height(x, z) + 2, z, 180);
          this.audio.play("boom");
        },
      });
      if (wonder) {
        this.toast(WONDER_TEXT[wonder], "info");
        this.chat.react(wonder);
      }
      const stars = this.rooftops.update(dt, this.player.x, this.player.z);
      if (stars) {
        this.save.money += stars * 60;
        this.audio.play("cash");
        this.toast(`Звезда с крыши: +${stars * 60} ₽`, "good");
      }
      this.races.update(dt);
      this.vendors.update(dt);
      this.tyreFx(dt);
      const night = isStreetNight(this.hour);
      if (night !== this.nightTold) {
        this.nightTold = night;
        if (night && this.save.school) this.notice("Ночь: открыты стрит-гонки. Смотрите вкладку «Улица» в телефоне");
      }
      const show = this.life.nearest(this.player.x, this.player.z, 55);
      this.audio.setStage(show && /concert|festival|parade|flashmob|wedding|carmeet/.test(show.type) ? 1 - Math.hypot(show.x - this.player.x, show.z - this.player.z) / 55 : 0);
      if (!this.races.active) this.checkGarage();
      this.checkArrivals();
      if (this.navPoint && Math.hypot(this.player.x - this.navPoint.x, this.player.z - this.navPoint.z) < 8) {
        this.navPoint = null;
        this.resetRoute();
      }
      this.updateRide(dt);
      this.updateRelics(dt);
      this.updateWorld(dt);
      this.updateOrders(dt);
      this.updateAuto(dt);
      this.updateIncidents(dt);
      this.updateRoute(dt);
      this.observe();
      if (refillContracts(this.save)) this.emit();
      if (this.control === "turns") this.addMileage(Math.abs(this.player.speed) * dt);
      this.chat.update(dt, { speed: Math.abs(this.player.speed), radioOn: this.audio.playing, radioChanges: this.audio.changes });
      const was = this.atStation;
      this.atStation = Math.abs(this.player.speed) < 1 && Math.hypot(this.player.x - STATION.x, this.player.z - (STATION.z - 6)) < 16;
      if (this.atStation && !was && (this.save.fuel < 90 || this.save.health < 90)) this.toast("Вы на АЗС: здесь сервис из меню уровня вдвое дешевле выездного", "info");
      this.updateAutoService(dt);
      for (const t of this.toasts) t.ttl -= dt;
      if (this.toasts.some((t) => t.ttl <= 0)) this.toasts = this.toasts.filter((t) => t.ttl > 0);
      if ((this.saveT += dt) > 8) {
        this.saveT = 0;
        storeSave(this.save);
      }
    } else {
      if (frozen || cine) this.audio.update(0, 0, 0);
      this.car.group.position.set(this.player.x, this.carY, this.player.z);
      this.car.group.rotation.y = this.player.h;
    }

    // камера (изометрия)
    const pl = this.player;
    this.venues.update(this.mode === "play" ? dt : 0, this.camFocus, pl, this.speakLine);
    if (this.venues.cine) {
      this.car.group.position.set(pl.x, this.carY, pl.z);
      this.car.group.rotation.set(0, pl.h, 0);
    }
    this.atmosphere.update(sim);
    if (this.races.mood) this.env.mood = this.races.mood;
    this.races.animate(sim, this.time);
    this.vendors.animate(sim, this.time);
    this.smoke.update(sim);
    let goal: THREE.Vector3;
    if (this.mode === "menu") {
      const a = this.time * 0.025;
      goal = new THREE.Vector3(-10 + Math.sin(a) * 110, 0, 10 + Math.cos(a * 1.3) * 80);
    } else {
      const lead = this.viewSize * 0.1;
      goal = new THREE.Vector3(pl.x + pl.vx * 0.35 - lead, this.rooftops.y ?? height(pl.x, pl.z) + (this.air?.y ?? 0) * 0.5, pl.z + pl.vz * 0.35 - lead);
    }
    const look = this.special?.focus;
    if (look && this.mode !== "menu") goal.lerp(new THREE.Vector3(look.x, look.y, look.z), 0.45);
    this.camFocus.lerp(goal, 1 - Math.exp(-dt * (this.mode === "menu" ? 1 : 4)));
    const dist = 260;
    const dir = new THREE.Vector3(1, 0.92, 1).normalize();
    this.camera.position.copy(this.camFocus).addScaledVector(dir, dist);
    this.camera.lookAt(this.camFocus);
    const zoom = this.venues.cine ? 1.75 : (this.boosting ? 0.9 : 1) / (this.special?.zoom ?? 1);
    if (Math.abs(this.camera.zoom - zoom) > 0.002) {
      this.camera.zoom += (zoom - this.camera.zoom) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();

    if (sim) {
      const horn = () => {
        if (this.mode === "play" && Math.abs(this.player.x - RAIL_X) < 70) this.audio.play("train");
      };
      this.traffic.update(sim, this.time, this.player, [...this.peopleOnRoad(), ...this.transit.blockers, ...this.incidents.blockers(), ...this.wonders.blockers()], this.env.night, horn);
      this.life.update(sim, this.time, this.camFocus, this.player, this.weather === "clear" || this.weather === "cloudy", (e: CityEvent) => {
        if (playing && (e.type === "fire" || e.type === "festival" || e.type === "accident" || e.type === "concert" || e.type === "parade" || e.type === "flashmob" || e.type === "robbery" || e.type === "magician" || e.type === "premiere")) this.toast(`${e.title} · ${e.where}`, "info");
      });
      this.city.animate(this.time, sim);
      this.decor.animate(this.time, this.env.night);
      this.flora.animate(this.time, this.env.night, this.camFocus);
      this.country.animate(this.time);
      this.wilds.animate(this.time);
      this.transit.update(sim, this.time, this.camFocus, this.player, this.env.night);
      this.stunts.update(sim, this.time);
      this.figures();
      this.crowd.update(sim, this.time, this.camFocus, this.weather === "rain" || this.weather === "storm", this.player, this.env.night);
    }

    // маркер цели
    const t = this.target;
    // там, где цель — сам предмет, указатель не нужен
    this.marker.visible = !!t && this.mode !== "menu" && !this.venues.cine && !this.challenges.active;
    if (t) {
      this.marker.position.set(t.x, height(t.x, t.z), t.z);
      this.marker.children[0].scale.setScalar(1 + Math.sin(this.time * 4) * 0.12);
      this.marker.children[1].position.y = 5.6 + Math.sin(this.time * 2.4) * 0.45;
      this.marker.children[1].rotation.y = this.time * 2;
    }

    this.env.update(sim, (this.save.minutes / 60) % 24, this.weather, this.camFocus, dist, this.time, () => this.mode === "play" && this.audio.play("thunder"));
    for (const l of this.headlights) l.intensity = this.env.night * 150;
    this.headGlow.color.setScalar(0.6 + this.env.night * 0.4);

    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const p = new THREE.Vector3(pl.x, this.carY + 1.5, pl.z).project(this.camera);
    const radius = this.mode === "menu" ? 0 : (size.y / (this.camera.top - this.camera.bottom)) * 7;
    uniforms.uCar.value.set(((p.x + 1) / 2) * size.x, ((p.y + 1) / 2) * size.y, (p.z + 1) / 2, radius);
    uniforms.uCarY.value = this.carY;

    // под открытым магазином город не перерисовываем — ресурсы нужны карточкам
    if (!this.shopOpen && !this.garageOpen && !this.trophyOpen) this.renderer.render(this.scene, this.camera);
    if ((this.emitT += dt) > 0.1) {
      this.emitT = 0;
      this.emit();
    }
  };
}
