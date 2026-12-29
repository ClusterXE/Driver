import * as THREE from "three";
import { atlas, buildCar, type CarMesh } from "./assets";
import { GameAudio } from "./audio";
import {
  BLOCKS, HALF, NODES, OUTER, ROAD_Y, SPAN, STATION, buildCity, findRoute, hasLight, lightState, nodePos, routeLength,
  type CityVisuals, type Spot, type V2,
} from "./city";
import {
  CARS, DRIVER_DAILY, DRIVER_NAMES, LICENSE_DAILY, PAX, UPGRADES, WEATHER, avgRating, driverIncome, hireCost, loadSave,
  makeOrder, newSave, officeCost, officeSlots, storeSave, timeInfo, type Order, type SaveData, type UpgradeId, type WeatherId,
} from "./economy";
import { Environment } from "./environment";
import { Traffic, makePerson } from "./traffic";

export type Phase = "toPickup" | "boarding" | "riding" | "leaving";

export interface Ride {
  order: Order;
  phase: Phase;
  score: number;
  log: Record<string, { text: string; delta: number }>;
  elapsed: number;
  timer: number;
  distStart: number;
}

export interface Result {
  name: string;
  stars: number;
  fare: number;
  tip: number;
  log: { text: string; delta: number }[];
  comment: string;
}

export interface Toast {
  id: number;
  text: string;
  tone: "good" | "bad" | "info";
  ttl: number;
}

const COMMENTS = [
  ["Это был кошмар! Жалоба отправлена.", "Я чуть не поседел!"],
  ["Очень неприятная поездка.", "Больше с вами не поеду."],
  ["Нормально, но есть куда расти.", "Доехали, и ладно."],
  ["Хорошая поездка, спасибо!", "Всё понравилось, почти идеально."],
  ["Лучший водитель в городе!", "Идеально! Как на облаке."],
];

export class Game {
  audio = new GameAudio();
  save: SaveData = loadSave() ?? newSave();
  hasSave = !!loadSave();
  mode: "menu" | "play" | "paused" = "menu";
  weather: WeatherId = "clear";
  forecast: WeatherId = "cloudy";
  private weatherLeft = 150; // игровые минуты
  orders: Order[] = [];
  ride: Ride | null = null;
  result: Result | null = null;
  toasts: Toast[] = [];
  speech = "";
  private speechT = 0;
  online = true;
  navStation = false;
  atStation = false;
  route: V2[] = [];
  routeDist = 0;
  player = { x: nodePos(3) + 14, z: nodePos(3) + 1.6, h: Math.PI / 2, vx: 0, vz: 0, speed: 0 };
  traffic!: Traffic;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 700);
  private city: CityVisuals;
  private env: Environment;
  private car!: CarMesh;
  private headlights: THREE.SpotLight[] = [];
  private headGlow!: THREE.MeshBasicMaterial;
  private tailMat = new THREE.MeshBasicMaterial({ color: 0x661111 });
  private keys = new Set<string>();
  private pedal = { gas: 0, brake: 0, steer: 0 };
  private raf = 0;
  private last = 0;
  private time = 0;
  private listeners = new Set<() => void>();
  private version = 0;
  private emitT = 0;
  private saveT = 0;
  private orderT = 1;
  private routeT = 0;
  private toastId = 1;
  private cooldown: Record<string, number> = {};
  private accum = { speed: 0, oncoming: 0, income: 0, incomeMin: 0 };
  private camFocus = new THREE.Vector3();
  private zoomIndex = 1;
  private viewSize = 52;
  private passenger: THREE.Group | null = null;
  private marker = new THREE.Group();
  private routeGroup = new THREE.Group();
  private host: HTMLElement;

  constructor(host: HTMLElement) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(this.renderer.domElement);

    this.city = buildCity();
    this.scene.add(this.city.group, this.marker, this.routeGroup);
    this.env = new Environment(this.scene, this.city);
    this.traffic = new Traffic(this.scene, this.city.material);
    this.traffic.setFleet(this.save.drivers.length);
    this.buildPlayerCar();
    this.buildMarker();
    this.camFocus.set(this.player.x, 0, this.player.z);

    window.addEventListener("resize", this.resize);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    this.renderer.domElement.addEventListener("wheel", this.onWheel, { passive: true });
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------- React ----------
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  private emit() {
    this.version++;
    this.listeners.forEach((f) => f());
  }

  // ---------- Геттеры ----------
  get carDef() {
    return CARS.find((c) => c.id === this.save.car) ?? CARS[0];
  }
  get rating() {
    return avgRating(this.save.ratings.slice(-20));
  }
  get hour() {
    return this.save.minutes / 60;
  }
  get kmh() {
    return Math.round(Math.abs(this.player.speed) * 3.6);
  }
  get target(): Spot | null {
    if (this.navStation) return STATION;
    if (!this.ride) return null;
    return this.ride.phase === "toPickup" || this.ride.phase === "boarding" ? this.ride.order.pickup : this.ride.order.dropoff;
  }

  // ---------- Действия ----------
  start(fresh: boolean) {
    if (fresh) {
      this.save = newSave();
      this.hasSave = false;
      this.ride = null;
      this.result = null;
      this.orders = [];
      this.removePassenger();
      this.traffic.clearFleet();
      this.weather = "clear";
      this.navStation = false;
      Object.assign(this.player, { x: nodePos(3) + 14, z: nodePos(3) + 1.6, h: Math.PI / 2, vx: 0, vz: 0, speed: 0 });
      this.buildPlayerCar();
    }
    this.audio.init();
    if (!this.audio.playing) this.audio.tune(0);
    this.mode = "play";
    this.toast("Смена началась! Примите заказ в телефоне (клавиша 1)", "info");
    this.emit();
  }

  togglePause() {
    if (this.mode === "menu") return;
    this.mode = this.mode === "paused" ? "play" : "paused";
    if (this.mode === "paused") this.audio.silence();
    this.keys.clear();
    this.emit();
  }

  toast(text: string, tone: Toast["tone"] = "info") {
    this.toasts = [...this.toasts.slice(-2), { id: this.toastId++, text, tone, ttl: 3.5 }];
    this.emit();
  }

  private say(text: string) {
    this.speech = text;
    this.speechT = 3.5;
  }

  acceptOrder(id: number) {
    const o = this.orders.find((q) => q.id === id);
    if (!o || this.ride) return;
    this.navStation = false;
    this.result = null;
    this.ride = {
      order: o, phase: "toPickup", score: 5, log: {}, elapsed: 0, timer: 0,
      distStart: routeLength(findRoute(this.player, this.player.h, o.pickup)),
    };
    this.orders = [];
    this.spawnPassenger(o);
    this.routeT = 0;
    this.toast(`Заказ принят: ${o.pickup.name}`, "good");
  }

  declineOrder(id: number) {
    this.orders = this.orders.filter((q) => q.id !== id);
    this.orderT = 4;
    this.emit();
  }

  cancelRide() {
    if (!this.ride) return;
    this.save.ratings.push(this.ride.phase === "riding" ? 1 : 3);
    this.save.ratings = this.save.ratings.slice(-50);
    this.ride = null;
    this.removePassenger();
    this.orderT = 5;
    this.toast("Заказ отменён — рейтинг пострадал", "bad");
  }

  closeResult() {
    this.result = null;
    this.emit();
  }

  toggleOnline() {
    this.online = !this.online;
    if (!this.online) this.orders = [];
    this.emit();
  }

  toggleStationNav() {
    this.navStation = !this.navStation;
    this.routeT = 0;
    this.emit();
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
    return Math.ceil(need * (kind === "fuel" ? 8 : 14) * (this.atStation ? 1 : 2));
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

  emergencyFuel() {
    this.save.money -= 600;
    this.save.fuel = Math.min(100, this.save.fuel + 25);
    this.toast("Техпомощь привезла 25% топлива (−600 ₽)", "info");
  }

  buyCar(id: string) {
    const def = CARS.find((c) => c.id === id)!;
    if (this.ride) return this.toast("Сначала завершите поездку", "bad");
    if (!this.save.owned.includes(id)) {
      if (!this.pay(def.price)) return;
      this.save.owned.push(id);
      this.audio.play("cash");
    }
    this.save.car = id;
    this.buildPlayerCar();
    this.orders = [];
    this.toast(`Вы за рулём: ${def.name}`, "good");
    this.persist();
  }

  buyUpgrade(id: UpgradeId) {
    const u = UPGRADES.find((q) => q.id === id)!;
    const lvl = this.save.upgrades[id];
    if (lvl >= u.cost.length || !this.pay(u.cost[lvl])) return;
    this.save.upgrades[id]++;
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

  setKey(code: string, down: boolean) {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  horn() {
    this.audio.play("horn");
    if (this.ride?.phase === "riding" && !this.cooldown.horn) {
      this.cooldown.horn = 6;
      this.penalize("horn", "Сигналил без причины", 0.1, "comfort");
    }
  }

  cycleZoom() {
    this.zoomIndex = (this.zoomIndex + 1) % 3;
    this.viewSize = [38, 52, 74][this.zoomIndex];
    this.resize();
  }

  // ---------- Ввод ----------
  private onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === "INPUT") return;
    if (e.code.startsWith("Arrow") || e.code === "Space") {
      e.preventDefault();
      (document.activeElement as HTMLElement)?.blur?.();
    }
    if (e.code === "Escape" || e.code === "KeyP") return this.togglePause();
    if (this.mode !== "play") return;
    if (!e.repeat) {
      if (e.code === "KeyH") this.horn();
      if (e.code === "KeyC") this.cycleZoom();
      if (e.code === "KeyM") this.audio.toggle();
      if (e.code === "KeyN") this.audio.tune(this.audio.station + 1);
      if (e.code === "Enter") {
        if (this.result) this.closeResult();
        else if (this.orders[0]) this.acceptOrder(this.orders[0].id);
      }
    }
    this.keys.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onBlur = () => this.keys.clear();
  private onWheel = (e: WheelEvent) => {
    this.viewSize = THREE.MathUtils.clamp(this.viewSize + Math.sign(e.deltaY) * 4, 32, 90);
    this.resize();
  };

  private resize = () => {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    const aspect = w / h;
    const vh = aspect < 1 ? this.viewSize * 1.25 : this.viewSize;
    this.camera.left = (-vh * aspect) / 2;
    this.camera.right = (vh * aspect) / 2;
    this.camera.top = vh / 2;
    this.camera.bottom = -vh / 2;
    this.camera.updateProjectionMatrix();
  };

  // ---------- Объекты ----------
  private buildPlayerCar() {
    if (this.car) this.scene.remove(this.car.group);
    const mat = new THREE.MeshLambertMaterial({ map: atlas() });
    this.car = buildCar(this.carDef.model, mat);
    if (this.carDef.model !== "car_taxi") {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.4, 0.55), new THREE.MeshBasicMaterial({ color: 0xffd21f }));
      sign.position.set(0, 1.85, -0.2);
      this.car.body.add(sign);
    }
    this.headlights = [];
    this.headGlow = new THREE.MeshBasicMaterial({ color: 0xfff6d0 });
    for (const x of [-0.6, 0.6]) {
      const l = new THREE.SpotLight(0xfff0c8, 0, 38, 0.5, 0.6, 1);
      l.position.set(x, 1.6, 1.9);
      l.target.position.set(x * 2, 0, 14);
      this.car.group.add(l, l.target);
      this.headlights.push(l);
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.06), this.headGlow);
      g.position.set(x, 0.75, 2.18);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.06), this.tailMat);
      t.position.set(x, 0.75, -2.18);
      this.car.body.add(g, t);
    }
    this.scene.add(this.car.group);
  }

  private buildMarker() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x35d07f, transparent: true, opacity: 0.85, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 3, 32), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = ROAD_Y + 0.1;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.2, 4), new THREE.MeshBasicMaterial({ color: 0x35d07f, depthTest: false, transparent: true, opacity: 0.9 }));
    cone.rotation.x = Math.PI;
    cone.renderOrder = 10;
    this.marker.add(ring, cone);
    this.marker.visible = false;
  }

  private curbPoint(s: Spot) {
    return s.horizontal ? { x: s.x, z: s.z + s.side * 2.4 } : { x: s.x + s.side * 2.4, z: s.z };
  }

  private spawnPassenger(o: Order) {
    this.removePassenger();
    const color = o.type === "vip" ? 0x1f2937 : o.type === "party" ? 0xd946ef : o.type === "careful" ? 0x0d9488 : o.type === "hurry" ? 0xef4444 : 0x2563eb;
    this.passenger = makePerson(color);
    const c = this.curbPoint(o.pickup);
    this.passenger.position.set(c.x, 0.5, c.z);
    this.scene.add(this.passenger);
  }

  private removePassenger() {
    if (this.passenger) this.scene.remove(this.passenger);
    this.passenger = null;
  }

  // ---------- Оценка ----------
  private penalize(key: string, text: string, amount: number, kind: "comfort" | "speed" | "time" | "safety", notify = true) {
    const r = this.ride;
    if (!r || (r.phase !== "riding" && !(r.phase === "toPickup" && kind === "safety"))) return;
    const p = PAX[r.order.type];
    let k = kind === "safety" ? 1 : p[kind];
    if (kind === "comfort") k *= 1 - this.carDef.comfort * 0.6 - this.save.upgrades.suspension * 0.1;
    if (r.phase === "toPickup") k *= 0.35;
    const d = Math.min(amount * k, r.score - 1);
    if (d <= 0) return;
    r.score -= d;
    const e = (r.log[key] ??= { text, delta: 0 });
    e.delta += d;
    if (notify) {
      this.toast(`−${d.toFixed(1)}★ ${text}`, "bad");
      if (r.phase === "riding") {
        const lines: Record<string, string> = {
          crash: "Эй! Вы что творите?!", ped: "ЧЕЛОВЕК! Остановите!", red: "Там же красный!", speed: "Не гоните так, пожалуйста!",
          lane: "Это встречка!", brake: "Ой! Полегче с тормозом.", turn: "Меня сейчас укачает…", curb: "Аккуратнее с бордюром!",
        };
        if (lines[key]) this.say(lines[key]);
      }
    }
  }

  private finishRide() {
    const r = this.ride!;
    const o = r.order;
    const p = PAX[o.type];
    const stars = THREE.MathUtils.clamp(Math.round(r.score), 1, 5);
    let tip = 0;
    const w = WEATHER[this.weather];
    const bonus = w.tip * (1 + (w.tip > 1 ? this.save.upgrades.climate * 0.15 : 0) + (this.audio.playing ? this.save.upgrades.audio * 0.08 : 0));
    const chance = stars <= 2 ? 0 : p.tip * ((stars - 2) / 3) * bonus;
    if (Math.random() < chance) tip = Math.round((o.fare * (0.07 + Math.random() * 0.23) * (stars / 5) * bonus) / 10) * 10;
    const fine = stars === 1 ? 0.6 : 1; // за 1★ агрегатор удерживает часть
    const fare = Math.round(o.fare * fine);
    this.save.money += fare + tip;
    this.save.tips += tip;
    this.save.rides++;
    this.save.ratings = [...this.save.ratings, stars].slice(-50);
    const log = Object.values(r.log);
    if (fine < 1) log.push({ text: "Удержано 40% тарифа", delta: 0 });
    const c = COMMENTS[stars - 1];
    this.result = { name: o.name, stars, fare, tip, log, comment: c[Math.floor(Math.random() * c.length)] };
    this.ride = null;
    this.orderT = 5;
    this.audio.play("cash");
    this.toast(`+${fare + tip} ₽ · ${"★".repeat(stars)}`, "good");
    this.persist();
  }

  // ---------- Симуляция ----------
  private drive(dt: number) {
    const pl = this.player;
    const def = this.carDef;
    const up = this.save.upgrades;
    const k = (...c: string[]) => c.some((q) => this.keys.has(q));
    const gas = k("KeyW", "ArrowUp");
    const back = k("KeyS", "ArrowDown");
    const steerIn = (k("KeyA", "ArrowLeft") ? 1 : 0) - (k("KeyD", "ArrowRight") ? 1 : 0);
    const hand = k("Space");
    // плавные педали: короткое нажатие — мягкое действие
    this.pedal.gas = gas ? Math.min(1, this.pedal.gas + dt * 1.8) : 0;
    this.pedal.brake = back ? Math.min(1, this.pedal.brake + dt * 1.6) : 0;
    this.pedal.steer += (steerIn - this.pedal.steer) * Math.min(1, dt * 9);

    const fx = Math.sin(pl.h);
    const fz = Math.cos(pl.h);
    let vf = pl.vx * fx + pl.vz * fz;
    let vl = pl.vx * fz - pl.vz * fx;
    const prevVf = vf;

    const grip = 1 - (1 - WEATHER[this.weather].grip) * 0.85;
    const power = this.save.fuel > 0 ? 1 : 0;
    const maxV = this.save.health > 5 ? def.maxSpeed : 6;
    const accel = def.accel * (1 + up.engine * 0.1) * (0.55 + grip * 0.45);
    const brake = def.brake * (1 + up.brakes * 0.12) * grip;
    let braking = 0;
    if (gas) {
      if (vf < -0.5) braking = brake * this.pedal.gas;
      else if (vf < maxV) vf += accel * this.pedal.gas * power * (1 - (vf / maxV) * 0.55) * dt;
    }
    if (back) {
      if (vf > 0.5) braking = brake * (0.3 + 0.7 * this.pedal.brake);
      else if (vf > -6) vf -= accel * 0.6 * this.pedal.brake * power * dt;
    }
    if (hand) braking = Math.max(braking, brake * 0.9);
    const drag = (gas || back ? 0.25 : 2) + Math.abs(vf) * 0.04;
    const dec = (braking + drag) * dt;
    vf = Math.abs(vf) <= dec ? 0 : vf - Math.sign(vf) * dec;

    // руление
    const turn = 2.5 / (1 + Math.abs(vf) / 22);
    let yaw = this.pedal.steer * turn * THREE.MathUtils.clamp(vf / 5.5, -1, 1) * (hand ? 1.3 : 1);
    // помощь удержания прямой
    if (!steerIn && Math.abs(vf) > 1) {
      const snap = Math.round(pl.h / (Math.PI / 2)) * (Math.PI / 2);
      const diff = snap - pl.h;
      if (Math.abs(diff) < 0.3) yaw += diff * 2.2 * Math.min(1, Math.abs(vf) / 6);
    }
    pl.h += yaw * dt;

    // боковое скольжение
    const lateralGrip = def.grip * grip * (hand ? 0.25 : 1);
    vl *= Math.exp(-lateralGrip * dt);
    const nfx = Math.sin(pl.h);
    const nfz = Math.cos(pl.h);
    pl.vx = nfx * vf + nfz * vl;
    pl.vz = nfz * vf - nfx * vl;
    // часть скорости следует за носом машины
    const prevX = pl.x;
    const prevZ = pl.z;
    pl.x += pl.vx * dt;
    pl.z += pl.vz * dt;
    pl.speed = vf;

    const dist = Math.abs(vf) * dt;
    this.save.fuel = Math.max(0, this.save.fuel - dist * def.fuel * (1 - up.tank * 0.18));

    this.collide();
    this.judge(dt, prevX, prevZ, vf, prevVf, braking, yaw, hand, grip);

    // визуал
    this.car.group.position.set(pl.x, ROAD_Y, pl.z);
    this.car.group.rotation.y = pl.h;
    const roll = THREE.MathUtils.clamp(-yaw * vf * 0.006, -0.09, 0.09);
    const pitch = THREE.MathUtils.clamp(braking * 0.004 * Math.sign(vf) - (gas ? this.pedal.gas * 0.025 : 0), -0.06, 0.07);
    this.car.body.rotation.z += (roll - this.car.body.rotation.z) * Math.min(1, dt * 8);
    this.car.body.rotation.x += (pitch - this.car.body.rotation.x) * Math.min(1, dt * 8);
    for (const w of this.car.wheels) w.rotation.x += (vf * dt) / 0.33;
    for (const f of this.car.front) f.rotation.y = this.pedal.steer * 0.45;
    this.tailMat.color.set(braking > 0 ? 0xff2222 : this.env.night > 0.5 ? 0xaa1a1a : 0x661111);
    this.audio.update(vf, this.pedal.gas * power, this.weather === "storm" ? 1.5 : this.weather === "rain" ? 1 : 0);
  }

  private impact(speed: number, what: "crash" | "curb") {
    if (speed < 1.5 || this.cooldown[what]) return;
    this.cooldown[what] = 1.2;
    const dmg = (speed - 1) * (what === "crash" ? 1.6 : 0.7);
    this.save.health = Math.max(0, this.save.health - dmg);
    this.audio.play("crash");
    const amt = THREE.MathUtils.clamp(speed * (what === "crash" ? 0.11 : 0.05), 0.2, 1.6);
    this.penalize(what, what === "crash" ? "Столкновение" : "Удар о бордюр", amt, "safety");
  }

  private collide() {
    const pl = this.player;
    const R = 1.05;
    for (const off of [1.25, -1.25]) {
      const fx = Math.sin(pl.h);
      const fz = Math.cos(pl.h);
      const cx = pl.x + fx * off;
      const cz = pl.z + fz * off;
      let nx = 0;
      let nz = 0;
      let push = 0;
      for (const b of BLOCKS) {
        if (cx < b.x0 - R || cx > b.x1 + R || cz < b.z0 - R || cz > b.z1 + R) continue;
        const qx = THREE.MathUtils.clamp(cx, b.x0, b.x1);
        const qz = THREE.MathUtils.clamp(cz, b.z0, b.z1);
        const d = Math.hypot(cx - qx, cz - qz);
        if (d > 0 && d < R) {
          nx = (cx - qx) / d;
          nz = (cz - qz) / d;
          push = R - d;
        } else if (d === 0) {
          const opts = [[cx - b.x0, -1, 0], [b.x1 - cx, 1, 0], [cz - b.z0, 0, -1], [b.z1 - cz, 0, 1]].sort((a, c) => a[0] - c[0]);
          [, nx, nz] = opts[0];
          push = opts[0][0] + R;
        }
      }
      if (push > 0) {
        this.resolve(nx, nz, push, "curb");
      }
      if (cx > OUTER - R) this.resolve(-1, 0, cx - (OUTER - R), "curb");
      if (cx < -OUTER + R) this.resolve(1, 0, -OUTER + R - cx, "curb");
      if (cz > OUTER - R) this.resolve(0, -1, cz - (OUTER - R), "curb");
      if (cz < -OUTER + R) this.resolve(0, 1, -OUTER + R - cz, "curb");

      // другие машины
      for (const c of this.traffic.cars) {
        if (Math.abs(c.x - pl.x) > 8 || Math.abs(c.z - pl.z) > 8) continue;
        for (const co of [1.25, -1.25]) {
          const ox = c.x + Math.sin(c.heading) * co;
          const oz = c.z + Math.cos(c.heading) * co;
          const d = Math.hypot(cx - ox, cz - oz);
          if (d < R * 2 && d > 0.01) {
            const ux = (cx - ox) / d;
            const uz = (cz - oz) / d;
            const rel = -((pl.vx - Math.sin(c.heading) * c.speed) * ux + (pl.vz - Math.cos(c.heading) * c.speed) * uz);
            this.impact(rel, "crash");
            if (rel > 1.5) c.stun = 1.8;
            this.resolve(ux, uz, R * 2 - d, null);
          }
        }
      }
    }
    // пешеходы
    for (const p of this.traffic.peds) {
      const q = this.traffic.pedPos(p);
      const dx = q.x - pl.x;
      const dz = q.z - pl.z;
      const fx = Math.sin(pl.h);
      const fz = Math.cos(pl.h);
      if (Math.abs(dx * fx + dz * fz) < 2.7 && Math.abs(dx * fz - dz * fx) < 1.4 && Math.abs(pl.speed) > 1 && p.scare <= 0) {
        p.scare = 2.4;
        p.pause = 2.4;
        this.audio.play("crash");
        this.penalize("ped", "Сбил пешехода!", 2.5, "safety");
        this.save.money -= 800;
        this.toast("Штраф за пешехода: −800 ₽", "bad");
        pl.vx *= 0.2;
        pl.vz *= 0.2;
      }
    }
  }

  private resolve(nx: number, nz: number, push: number, what: "curb" | null) {
    const pl = this.player;
    pl.x += nx * push;
    pl.z += nz * push;
    const vn = pl.vx * nx + pl.vz * nz;
    if (vn < 0) {
      if (what) this.impact(-vn, what);
      pl.vx -= nx * vn * 1.25;
      pl.vz -= nz * vn * 1.25;
      pl.vx *= 0.97;
      pl.vz *= 0.97;
    }
  }

  private judge(dt: number, px: number, pz: number, vf: number, prevVf: number, braking: number, yaw: number, hand: boolean, grip: number) {
    const pl = this.player;
    const v = Math.abs(vf);
    const soft = 1 + this.carDef.comfort * 0.5 + this.save.upgrades.suspension * 0.12;

    // превышение: лимит 60, в плохую погоду комфортно 45
    const limit = grip < 0.75 ? 12.8 : 17.2;
    if (v > limit) {
      this.accum.speed += dt;
      if (this.accum.speed > 1.8) {
        this.accum.speed = 0;
        this.penalize("speed", grip < 0.75 ? "Гонка по скользкой дороге" : "Превышение скорости", 0.2, "speed");
        if (v > 21 && !this.cooldown.camera) {
          this.cooldown.camera = 15;
          this.save.money -= 250;
          this.toast("📸 Камера: превышение, −250 ₽", "bad");
        }
      }
    } else this.accum.speed = Math.max(0, this.accum.speed - dt);

    // резкое торможение и повороты
    if (braking > 12.5 * soft && v > 7 && !this.cooldown.brake && vf < prevVf) {
      this.cooldown.brake = 2.5;
      this.penalize("brake", hand ? "Ручник на ходу" : "Резкое торможение", hand ? 0.35 : 0.2, "comfort");
    }
    if (Math.abs(vf * yaw) > 14 * soft && !this.cooldown.turn) {
      this.cooldown.turn = 2.5;
      this.penalize("turn", "Резкий поворот", 0.2, "comfort");
    }

    // красный свет
    for (const horizontal of [true, false]) {
      const ni = Math.round((pl.x + HALF) / SPAN);
      const nj = Math.round((pl.z + HALF) / SPAN);
      if (ni < 0 || nj < 0 || ni >= NODES || nj >= NODES || !hasLight(ni, nj)) break;
      const now = horizontal ? Math.abs(pl.x - nodePos(ni)) : Math.abs(pl.z - nodePos(nj));
      const before = horizontal ? Math.abs(px - nodePos(ni)) : Math.abs(pz - nodePos(nj));
      const cross = horizontal ? Math.abs(pl.z - nodePos(nj)) : Math.abs(pl.x - nodePos(ni));
      if (before > 5 && now <= 5 && cross < 5 && v > 2 && lightState(this.time, ni, nj, horizontal) === "r" && !this.cooldown.red) {
        this.cooldown.red = 3;
        this.audio.play("bad");
        this.penalize("red", "Проезд на красный", 0.7, "safety");
        this.save.money -= 300;
        this.toast("📸 Камера: красный свет, −300 ₽", "bad");
      }
    }

    // встречная полоса
    const fx = Math.sin(pl.h);
    const fz = Math.cos(pl.h);
    const horizontal = Math.abs(fx) > 0.9;
    let oncoming = false;
    if (v > 4 && (horizontal || Math.abs(fz) > 0.9)) {
      const along = horizontal ? pl.x : pl.z;
      const across = horizontal ? pl.z : pl.x;
      const line = nodePos(Math.round((across + HALF) / SPAN));
      const cross = nodePos(Math.round((along + HALF) / SPAN));
      const dir = Math.sign(vf);
      const off = horizontal ? (pl.z - line) * Math.sign(fx) * dir : (pl.x - line) * -Math.sign(fz) * dir;
      if (Math.abs(across - line) < 5 && Math.abs(along - cross) > 7 && off < -0.7) oncoming = true;
    }
    if (oncoming) {
      this.accum.oncoming += dt;
      if (this.accum.oncoming > 1.3) {
        this.accum.oncoming = 0;
        this.penalize("lane", "Езда по встречной", 0.25, "safety");
      }
    } else this.accum.oncoming = Math.max(0, this.accum.oncoming - dt);
  }

  private updateRide(dt: number) {
    const r = this.ride;
    const pl = this.player;
    if (!r) return;
    const o = r.order;
    const stopped = Math.abs(pl.speed) < 1;
    if (r.phase === "toPickup") {
      r.elapsed += dt;
      const patience = r.distStart / 8 + 15;
      if (r.elapsed > patience && !r.log.wait) {
        r.log.wait = { text: "Долгая подача", delta: 0.4 };
        r.score -= 0.4;
        this.toast("−0.4★ Клиент заждался", "bad");
      }
      if (r.elapsed > patience * 2.5) {
        this.toast(`${o.name} отменил заказ`, "bad");
        this.cancelRide();
        return;
      }
      if (stopped && Math.hypot(pl.x - o.pickup.x, pl.z - o.pickup.z) < 6.5) {
        r.phase = "boarding";
        r.timer = 0;
      }
    } else if (r.phase === "boarding" || r.phase === "leaving") {
      const leaving = r.phase === "leaving";
      r.timer += dt;
      pl.vx *= 0.8;
      pl.vz *= 0.8;
      if (this.passenger) {
        const curb = this.curbPoint(leaving ? o.dropoff : o.pickup);
        const t = Math.min(1, r.timer / 1.3);
        const a = leaving ? { x: pl.x, z: pl.z } : curb;
        const b = leaving ? curb : { x: pl.x, z: pl.z };
        this.passenger.visible = true;
        this.passenger.position.set(a.x + (b.x - a.x) * t, 0.5 + Math.abs(Math.sin(t * 12)) * 0.2, a.z + (b.z - a.z) * t);
      }
      if (r.timer > 1.4) {
        this.audio.play("door");
        if (leaving) {
          const left = this.passenger;
          this.passenger = null;
          if (left) setTimeout(() => this.scene.remove(left), 2500);
          this.finishRide();
        } else {
          r.phase = "riding";
          r.elapsed = 0;
          if (this.passenger) this.passenger.visible = false;
          this.say(PAX[o.type].note);
          this.toast(`${o.name} в машине. Везём: ${o.dropoff.name}`, "info");
          this.routeT = 0;
        }
      }
    } else if (r.phase === "riding") {
      r.elapsed += dt;
      if (r.elapsed > o.eta) this.penalize("late", "Опоздание", 0.018 * dt, "time", false);
      if (stopped && Math.hypot(pl.x - o.dropoff.x, pl.z - o.dropoff.z) < 6.5) {
        r.phase = "leaving";
        r.timer = 0;
      }
    }
  }

  private updateWorld(dt: number) {
    const s = this.save;
    const gameMin = dt * 2;
    s.minutes += gameMin;
    this.weatherLeft -= gameMin;
    if (this.weatherLeft <= 0) {
      this.weather = this.forecast;
      const list = (Object.keys(WEATHER) as WeatherId[]).filter((w) => w !== this.weather);
      let r = Math.random() * list.reduce((a, w) => a + WEATHER[w].weight, 0);
      this.forecast = list.find((w) => (r -= WEATHER[w].weight) <= 0) ?? "clear";
      this.weatherLeft = 90 + Math.random() * 150;
      this.toast(`${WEATHER[this.weather].icon} Погода: ${WEATHER[this.weather].label}. Тариф ×${WEATHER[this.weather].price}`, "info");
    }
    // доход автопарка
    const income = s.drivers.reduce((a, d) => a + driverIncome(d) * timeInfo(this.hour).mult * WEATHER[this.weather].price, 0);
    this.accum.income += (income * gameMin) / 60;
    this.accum.incomeMin += gameMin;
    if (this.accum.incomeMin >= 60) {
      const got = Math.round(this.accum.income);
      if (got > 0) {
        const total = s.drivers.reduce((a, d) => a + driverIncome(d), 0);
        s.drivers.forEach((d) => (d.earned += Math.round((got * driverIncome(d)) / total)));
        s.money += got;
        this.toast(`🚕 Автопарк заработал +${got} ₽`, "good");
      }
      this.accum.income = 0;
      this.accum.incomeMin = 0;
    }
    if (s.minutes >= 1440) {
      s.minutes -= 1440;
      const cost = LICENSE_DAILY + s.drivers.length * DRIVER_DAILY;
      s.money -= cost;
      s.day++;
      this.toast(`📅 День ${s.day}. Расходы за сутки: −${cost} ₽`, "info");
    }
  }

  private updateOrders(dt: number) {
    const before = this.orders.length;
    this.orders = this.orders.filter((o) => o.expires > this.time);
    if (before !== this.orders.length) this.emit();
    if (!this.online || this.ride) return;
    this.orderT -= dt;
    if (this.orderT <= 0 && this.orders.length < 3) {
      this.orders.push(makeOrder({ from: this.player, hour: this.hour, weather: this.weather, car: this.carDef, rating: this.rating, now: this.time }));
      this.audio.play("order");
      this.orderT = (this.rating >= 4 ? 5 : 11) + Math.random() * 6;
      this.emit();
    }
  }

  private updateRoute(dt: number) {
    this.routeT -= dt;
    if (this.routeT > 0) return;
    this.routeT = 0.25;
    const t = this.target;
    this.route = t ? findRoute(this.player, this.player.h, t) : [];
    this.routeDist = t ? routeLength(this.route) : 0;
    this.routeGroup.clear();
    for (let i = 1; i < this.route.length; i++) {
      const a = this.route[i - 1];
      const b = this.route[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.5) continue;
      const dx = (b.x - a.x) / len;
      const dz = (b.z - a.z) / len;
      for (let d = 2; d < len; d += 4) {
        const m = new THREE.Mesh(this.arrowGeo, this.arrowMat);
        m.position.set(a.x + dx * d - dz * 1.6, ROAD_Y + 0.09, a.z + dz * d + dx * 1.6);
        m.rotation.y = Math.atan2(dx, dz);
        this.routeGroup.add(m);
      }
    }
  }

  private arrowGeo = (() => {
    const g = new THREE.BufferGeometry();
    const v = [0, 0, 0.9, 0.7, 0, -0.3, 0.7, 0, -0.9, 0, 0, 0.9, 0.7, 0, -0.9, 0, 0, 0.3, 0, 0, 0.9, 0, 0, 0.3, -0.7, 0, -0.9, 0, 0, 0.9, -0.7, 0, -0.9, -0.7, 0, -0.3];
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    return g;
  })();
  private arrowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.last = now;
    const playing = this.mode === "play";
    const sim = playing ? dt : this.mode === "menu" ? dt : 0;
    this.time += sim;

    if (playing) {
      for (const k in this.cooldown) {
        this.cooldown[k] -= dt;
        if (this.cooldown[k] <= 0) delete this.cooldown[k];
      }
      this.drive(dt);
      this.updateRide(dt);
      this.updateWorld(dt);
      this.updateOrders(dt);
      this.updateRoute(dt);
      const was = this.atStation;
      this.atStation = Math.abs(this.player.speed) < 1 && Math.hypot(this.player.x - STATION.x, this.player.z - STATION.z) < 7;
      if (this.atStation && !was) this.toast("⛽ Вы на АЗС — откройте «Бизнес → Сервис»", "info");
      if (this.speechT > 0 && (this.speechT -= dt) <= 0) this.speech = "";
      for (const t of this.toasts) t.ttl -= dt;
      if (this.toasts.some((t) => t.ttl <= 0)) this.toasts = this.toasts.filter((t) => t.ttl > 0);
      if ((this.saveT += dt) > 8) {
        this.saveT = 0;
        storeSave(this.save);
      }
    } else {
      this.car.group.position.set(this.player.x, ROAD_Y, this.player.z);
      this.car.group.rotation.y = this.player.h;
    }
    if (sim) this.traffic.update(sim, this.time, this.player, this.env.night);

    // маркер цели
    const t = this.target;
    this.marker.visible = !!t;
    if (t) {
      this.marker.position.set(t.x, 0, t.z);
      this.marker.children[0].scale.setScalar(1 + Math.sin(this.time * 4) * 0.12);
      this.marker.children[1].position.y = 6 + Math.sin(this.time * 3) * 0.7;
      this.marker.children[1].rotation.y = this.time * 2;
    }
    if (this.passenger && this.ride?.phase === "toPickup") {
      this.passenger.position.y = 0.5 + Math.max(0, Math.sin(this.time * 6)) * 0.25;
    }

    // камера (изометрия)
    const lead = this.viewSize * 0.11;
    const goal = new THREE.Vector3(this.player.x + this.player.vx * 0.35 - lead, 0, this.player.z + this.player.vz * 0.35 - lead);
    this.camFocus.lerp(goal, 1 - Math.exp(-dt * 4));
    const dist = 250;
    const dir = new THREE.Vector3(1, 0.9, 1).normalize();
    this.camera.position.copy(this.camFocus).addScaledVector(dir, dist);
    this.camera.lookAt(this.camFocus);
    this.camera.updateMatrixWorld();

    this.env.update(sim, (this.save.minutes / 60) % 24, this.weather, this.camFocus, dist, this.time, () => this.audio.play("thunder"));
    for (const l of this.headlights) l.intensity = this.env.night * 140;
    this.headGlow.color.setScalar(0.6 + this.env.night * 0.4);

    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const p = new THREE.Vector3(this.player.x, 1.5, this.player.z).project(this.camera);
    this.city.cutout.uCar.value.set(((p.x + 1) / 2) * size.x, ((p.y + 1) / 2) * size.y, (p.z + 1) / 2);
    this.city.cutout.uRadius.value = (size.y / (this.camera.top - this.camera.bottom)) * 6.5;

    this.renderer.render(this.scene, this.camera);
    if ((this.emitT += dt) > 0.12) {
      this.emitT = 0;
      this.emit();
    }
  };
}
